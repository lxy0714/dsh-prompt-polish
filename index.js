/**
 * dsh-prompt-polish · Host half
 *
 * 提示词润色插件的服务端。同源 HTTP 路由 /_dsh/prompt-polish/*：
 *   GET  /config      读配置
 *   POST /config      写配置
 *   GET  /models      列出 provider 及其模型
 *   POST /polish      润色：{ text, strength?, mode?, provider?, model? }
 *                     → { text, variants?, usage?, model, strength, mode, elapsedMs }
 *   POST /polish/batch 多方案：{ text, strength?, mode? } → { variants: [...] }
 *
 * 配置落在 $DSH_HOME/storages/dsh-prompt-polish.json（自行读写，原子写）。
 * LLM 走官方 ctx.llm.stream(GenerateOptions)。
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROUTE_PREFIX = '/_dsh/prompt-polish';

/** Client-side failures land here so they can be read from disk. */
const LOG_ROUTE = `${ROUTE_PREFIX}/log`;

const DEFAULTS = {
  enabled: true,
  provider: '',
  model: '',
  strength: 'standard',
  mode: 'polish',
  followSession: true,
  showCost: true,
  styleNote: '',
};

/** 5 档强度：每一档有自己的 system prompt。 */
const STRENGTHS = ['minimal', 'light', 'standard', 'thorough', 'exhaustive'];

const STRENGTH_PROMPTS = {
  minimal:
    '只做最低限度的修正：修正错别字、语法错误和明显不通顺的表达。保持原文结构、语气、长度和措辞，不做任何改写或扩写。输出必须直接是修正后的文本，不要解释。',
  light:
    '轻度润色：让语句更通顺、用词更准确，合并啰嗦的表达，但不改变原文结构、不增删要点。输出必须直接是润色后的文本，不要解释。',
  standard:
    '优化这段提示词：让表述更清晰、更具体，结构更合理，补足必要的上下文和约束，同时忠实保留原意。不要添加用户没有要求的任务或虚构细节。输出必须直接是润色后的文本，不要解释。',
  thorough:
    '把这段提示词重写成结构完整、高质量的专业提示词：明确目标、背景、约束、期望输出格式和验收标准；消除歧义，把模糊形容词换成可执行的要求。只保留原始意图和事实，不要臆造新任务。输出必须是完整提示词正文，不要解释或前缀。',
  exhaustive:
    '把这段提示词重写成一份可直接交付的详细规格：分节输出目标、背景、输入与假设、功能要求、约束与边界、输出格式、验收标准、以及需要用户确认的未知项占位。要求逐条可执行、无歧义；不得编造具体事实，缺失信息用明确的占位符标出。输出必须是完整正文，不要解释。',
};

/** 玩法模板：往哪个方向改。 */
const MODES = ['polish', 'clarify', 'concise', 'steps', 'translate', 'review'];

const MODE_PROMPTS = {
  polish: '',
  clarify:
    '\n\n额外要求：重点补全用户没写但完成任务必需的信息，用「待确认：」列出缺失项；不要编造事实。',
  concise:
    '\n\n额外要求：在不丢失关键约束的前提下压缩篇幅，目标长度不超过原文的 2/3，去掉客套和重复。',
  steps:
    '\n\n额外要求：把任务拆成有序的执行步骤清单（每条一个动作），保留原有的目标与约束。',
  translate:
    '\n\n额外要求：把提示词翻译成英文（专有名词、代码、路径保持原样），输出英文版本，不要附加中文对照。',
  review:
    '\n\n注意：这是审查模式。不要改写提示词本身，改为指出它的具体问题：歧义处、缺失的约束、无法验收的要求、可能被误解的地方，逐条给出简短建议。输出中文清单。',
};

const BATCH_SPECS = [
  { id: 'conservative', strength: 'light', label: '保守' },
  { id: 'standard', strength: 'standard', label: '标准' },
  { id: 'aggressive', strength: 'thorough', label: '激进' },
];

function normalizeChoice(value, allowed, fallback) {
  return allowed.indexOf(value) >= 0 ? value : fallback;
}

function storageFile() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(home, 'storages', 'dsh-prompt-polish.json');
}

function logFile() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(home, 'logs', 'dsh-prompt-polish', 'client.log');
}

/**
 * Client log caps. These routes carry no authentication beyond the loopback
 * `Host` check, so an unlimited append would let any local process fill the
 * user's disk. The file is rotated in place once it passes the cap.
 */
const CLIENT_LOG_MAX_BYTES = 512 * 1024;

/** Accept at most this many reports per rolling window from this process. */
const CLIENT_LOG_MAX_PER_MINUTE = 60;
let clientLogWindowStart = 0;
let clientLogCount = 0;

/** Rate limit one log report; returns false when the caller is over budget. */
function clientLogAllowed(now = Date.now()) {
  if (now - clientLogWindowStart >= 60_000) {
    clientLogWindowStart = now;
    clientLogCount = 0;
  }
  clientLogCount += 1;
  return clientLogCount <= CLIENT_LOG_MAX_PER_MINUTE;
}

/** Append one client report; never throws into the route. */
function appendClientLog(entry) {
  try {
    const f = logFile();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const line = JSON.stringify(entry) + '\n';
    // Rotate before appending so the file never grows past the cap. Keeping one
    // previous generation preserves the report that likely explains a loop.
    try {
      const size = fs.statSync(f).size;
      if (size + Buffer.byteLength(line) > CLIENT_LOG_MAX_BYTES) {
        fs.renameSync(f, f + '.1');
      }
    } catch { /* first write, or rename raced another writer: just append */ }
    fs.appendFileSync(f, line, 'utf8');
  } catch { /* logging must never break a request */ }
}

function readStored() {
  try {
    const f = storageFile();
    if (!fs.existsSync(f)) return {};
    return JSON.parse(fs.readFileSync(f, 'utf8')) || {};
  } catch {
    return {};
  }
}

function writeStored(obj) {
  try {
    const f = storageFile();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const tmp = f + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmp, f);
    return true;
  } catch {
    return false;
  }
}

function normConfig(raw, fallback) {
  const src = raw || {};
  const fb = fallback || DEFAULTS;
  return {
    enabled: src.enabled !== undefined ? !!src.enabled : fb.enabled,
    provider: typeof src.provider === 'string' ? src.provider : fb.provider,
    model: typeof src.model === 'string' ? src.model : fb.model,
    strength: normalizeChoice(src.strength !== undefined ? src.strength : fb.strength, STRENGTHS, 'standard'),
    mode: normalizeChoice(src.mode !== undefined ? src.mode : fb.mode, MODES, 'polish'),
    followSession: src.followSession !== undefined ? !!src.followSession : fb.followSession,
    showCost: src.showCost !== undefined ? !!src.showCost : fb.showCost,
    styleNote: typeof src.styleNote === 'string' ? src.styleNote.slice(0, 500) : fb.styleNote,
  };
}

async function readJsonBody(req, maxBytes = 256 * 1024) {
  let body = '';
  let bytes = 0;
  for await (const chunk of req) {
    bytes += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.byteLength;
    if (bytes > maxBytes) throw Object.assign(new Error('request body too large'), { status: 413 });
    body += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
  }
  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch {
    throw Object.assign(new Error('invalid JSON body'), { status: 400 });
  }
}

function writeJson(res, value, status = 200) {
  res.statusCode = status;
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(value));
}

/**
 * Loopback host names we accept verbatim. A request whose `Host`/authority is
 * anything else is refused, because this plugin's routes have no other
 * authentication: anything able to reach them can spend the user's model quota.
 */
const LOOPBACK_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/** Header fields may arrive as arrays; take the first value only. */
function headerString(value) {
  if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : '';
  return typeof value === 'string' ? value : '';
}

/**
 * Parse an HTTP authority (`host` or `host:port`) into a normalized hostname,
 * refusing anything the WHATWG URL parser would reinterpret. The previous
 * prefix check (`startsWith('127.0.0.1:')`) admitted `127.0.0.1:62045@evil.com`,
 * which parses to the host `evil.com`; parsing first removes that class of bug.
 * @returns the lowercased hostname, or null when the authority is not loopback.
 */
function loopbackHostname(authority) {
  const raw = String(authority || '').trim();
  if (!raw) return null;
  // A well-formed authority is only `host` or `host:port`. Any path, query,
  // fragment, userinfo separator or backslash means the caller sent something
  // else — `localhost:62045/`, `127.0.0.1:62045@evil.com` — so refuse instead
  // of letting the URL parser reinterpret which part is the real host.
  if (/[/\\?#@\s]/.test(raw)) return null;
  let parsed;
  try {
    // A placeholder scheme is enough: we only read back the parsed authority.
    parsed = new URL(`http://${raw}`);
  } catch {
    return null;
  }
  // Belt and braces: even with the character filter above, never trust a parse
  // that produced userinfo or a non-root path.
  if (parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) return null;
  const name = parsed.hostname.toLowerCase();
  return LOOPBACK_HOSTNAMES.has(name) ? name : null;
}

/**
 * Decide whether one request may use these routes.
 *
 * Requires a loopback `Host` authority, and — when the browser sends `Origin`
 * — an origin whose hostname is the same loopback authority, so a page on any
 * other site cannot drive these routes cross-origin. Requests without `Origin`
 * are allowed only because same-origin `fetch` from the app itself omits it for
 * some GETs; they still had to pass the loopback `Host` check.
 */
function isAllowed(req) {
  try {
    const hostName = loopbackHostname(headerString(req.headers?.host));
    if (!hostName) return false;

    const rawOrigin = req.headers?.origin;
    // Absent Origin: not a cross-origin browser request we can see; the
    // loopback Host check above still had to pass.
    if (rawOrigin === undefined) return true;

    const origin = headerString(rawOrigin);
    // An opaque origin serializes to the literal string `null` (sandboxed
    // iframe, `file:` document, some redirects). It carries no host to compare,
    // so it is refused instead of silently matching.
    if (!origin || origin === 'null') return false;

    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.hostname.toLowerCase() !== hostName) return false;
    // The browser always includes the port for a non-default scheme; require it
    // to match the Host header so `localhost:62045` cannot be driven by
    // `localhost:9999`.
    return parsed.port === loopbackPort(headerString(req.headers?.host));
  } catch {
    return false;
  }
}

/** Port as the URL parser reads it, or '' for the scheme default. */
function loopbackPort(authority) {
  try {
    return new URL(`http://${String(authority || '').trim()}`).port;
  } catch {
    return '\u0000';
  }
}

/**
 * Keep the numeric usage fields we can show. Adapters name these differently,
 * so collect every finite number instead of assuming one shape.
 */
function pickUsage(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const out = {};
  for (const [key, v] of Object.entries(usage)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Abort signal that fires when the caller goes away.
 *
 * A closed panel or a page refresh destroys the socket, and without this the
 * stream keeps generating and billing tokens with nobody to read the result.
 * The batch route pays triple, so it matters most there.
 */
function clientAbortSignal(req, res) {
  const controller = new AbortController();
  // `res` emits 'close' both on normal completion and on abort; aborting an
  // already-finished controller is a no-op, so one listener covers both.
  const abort = () => {
    if (!controller.signal.aborted) controller.abort();
  };
  if (typeof res?.on === 'function') {
    res.on('close', abort);
    res.on('error', abort);
  }
  if (typeof req?.on === 'function') req.on('aborted', abort);
  return { signal: controller.signal, dispose: () => controller.abort() };
}

/**
 * Track one in-flight generation so an identical request can join it.
 *
 * Double-clicking the button, or the panel re-issuing the same request after a
 * render, otherwise pays for the same completion twice. Keyed by everything that
 * changes the prompt or the route, so a genuine difference still costs a call.
 */
const inFlight = new Map();

function dedupeKey(parts) {
  return JSON.stringify(parts);
}

/**
 * Run `factory` once per key while it is in progress.
 *
 * The returned entry carries its own AbortController: the first caller owns the
 * network request, and joining callers wait on the shared promise. When every
 * participant has gone away the shared work is aborted so nothing keeps billing.
 */
function joinOrStart(key, run) {
  const existing = inFlight.get(key);
  if (existing) {
    existing.waiters += 1;
    return existing;
  }
  const entry = { waiters: 1, promise: null, controller: new AbortController(), settled: false };
  entry.promise = (async () => run(entry.controller.signal))();
  inFlight.set(key, entry);
  // Clear on settle so a later identical request starts fresh rather than
  // replaying a stale result.
  entry.promise.then(
    () => {
      entry.settled = true;
      if (inFlight.get(key) === entry) inFlight.delete(key);
    },
    () => {
      entry.settled = true;
      if (inFlight.get(key) === entry) inFlight.delete(key);
    },
  );
  return entry;
}

/** Release one participant; abort the shared work when the last one leaves. */
function leave(key, entry) {
  entry.waiters -= 1;
  if (entry.waiters > 0) return;
  if (inFlight.get(key) === entry) inFlight.delete(key);
  // A finished generation has nothing left to cancel. Aborting it anyway would
  // make a late listener observe a spurious cancellation for work that already
  // succeeded, so only an outstanding run is aborted.
  if (!entry.settled && !entry.controller.signal.aborted) entry.controller.abort();
}

export const name = 'dsh-prompt-polish';
export const inject = ['webServer'];

export function apply(ctx, config = {}) {
  const initial = normConfig(config, DEFAULTS);

  let current = normConfig({ ...initial, ...readStored() }, initial);

  function getConfig() {
    return { ...current };
  }

  function saveConfig(patch) {
    const next = normConfig({ ...current, ...(patch || {}) }, current);
    current = next;
    writeStored(next);
    return { ...next };
  }

  function getLlm() {
    try {
      return typeof ctx.get === 'function' ? ctx.get('llm') : null;
    } catch {
      return null;
    }
  }

  function defaultRoute() {
    try {
      const picker = typeof ctx.get === 'function' ? ctx.get('agentDefaultModel') : null;
      const sel = picker && typeof picker.currentSelection === 'function' ? picker.currentSelection() : null;
      return sel || null;
    } catch {
      return null;
    }
  }

  /**
   * Resolve the route for one request.
   * A session-following config prefers the caller's own route when given, so the
   * result matches what the user already has selected in this conversation.
   */
  function resolveRoute(body, cfg) {
    // An explicit per-request route always wins (the panel's own pickers).
    let provider = (typeof body.provider === 'string' && body.provider) || '';
    let model = (typeof body.model === 'string' && body.model) || '';
    if (provider && model) return { provider, model };

    // Follow-the-default mode ignores the plugin's pinned pair, so the button
    // matches whatever model the user already selected for this profile.
    const sel = defaultRoute();
    if (cfg.followSession) {
      if (!provider && sel && typeof sel.provider === 'string') provider = sel.provider;
      if (!model && sel && typeof sel.model === 'string') model = sel.model;
    }
    if (!provider && cfg.provider) provider = cfg.provider;
    if (!model && cfg.model) model = cfg.model;
    if (!provider && sel && typeof sel.provider === 'string') provider = sel.provider;
    if (!model && sel && typeof sel.model === 'string') model = sel.model;
    return { provider, model };
  }

  function buildSystem(strength, mode) {
    const base = STRENGTH_PROMPTS[strength] || STRENGTH_PROMPTS.standard;
    const extra = MODE_PROMPTS[mode] || '';
    const style = current.styleNote ? `\n\n用户长期偏好（请遵守）：${current.styleNote}` : '';
    return `${base}${extra}${style}\n\n下面是用户写的提示词，请按上述要求处理：`;
  }

  /**
   * Run one completion and collect text plus usage.
   * `review` and `translate` modes return prose, everything else returns prompt text.
   */
  async function runOne(llm, provider, model, text, strength, mode, sessionId, signal) {
    const startedAt = Date.now();
    let out = '';
    let usage = null;
    let failure = null;
    const stream = llm.stream({
      provider,
      model,
      system: buildSystem(strength, mode),
      messages: [{ role: 'user', content: [{ type: 'text', text }] }],
      maxTokens: strength === 'exhaustive' || mode === 'steps' ? 6000 : 4096,
      ...(sessionId ? { sessionId } : {}),
      ...(signal ? { signal } : {}),
    });
    for await (const chunk of stream) {
      if (chunk.type === 'text-delta') {
        out += chunk.text || '';
      } else if (chunk.type === 'usage') {
        usage = pickUsage(chunk.usage) || usage;
      } else if (chunk.type === 'finish') {
        const r = chunk.reason;
        if (r && r.kind === 'error') {
          const f = r.failure || {};
          failure = { code: f.code || 'llm-error', message: f.message || 'llm error' };
        } else if (r && r.kind === 'aborted') {
          failure = { code: 'aborted', message: 'aborted' };
        }
      }
    }
    return { text: out.trim(), usage, failure, elapsedMs: Date.now() - startedAt };
  }

  const handler = async (req, res) => {
    if (!isAllowed(req)) {
      writeJson(res, { ok: false, error: { code: 'forbidden', message: 'untrusted host' } }, 403);
      return;
    }
    const urlPath = (req.url || '').split(/[?#]/, 1)[0];
    const method = req.method || 'GET';
    try {
      if (method === 'GET' && urlPath === `${ROUTE_PREFIX}/config`) {
        writeJson(res, { ok: true, value: getConfig() });
        return;
      }

      if (method === 'POST' && urlPath === `${ROUTE_PREFIX}/config`) {
        const body = await readJsonBody(req);
        writeJson(res, { ok: true, value: saveConfig(body || {}) });
        return;
      }

      if (method === 'POST' && urlPath === LOG_ROUTE) {
        const body = await readJsonBody(req);
        // Bound disk use: this endpoint needs no credentials beyond the loopback
        // Host check, so it must not accept unbounded traffic.
        if (!clientLogAllowed()) {
          writeJson(res, { ok: false, error: { code: 'rate-limited', message: 'too many log reports' } }, 429);
          return;
        }
        appendClientLog({
          time: new Date().toISOString(),
          where: typeof body.where === 'string' ? body.where.slice(0, 120) : 'unknown',
          message: typeof body.message === 'string' ? body.message.slice(0, 2000) : '',
          stack: typeof body.stack === 'string' ? body.stack.slice(0, 4000) : '',
        });
        writeJson(res, { ok: true, value: true });
        return;
      }

      if (method === 'GET' && urlPath === `${ROUTE_PREFIX}/models`) {
        const llm = getLlm();
        if (!llm || typeof llm.listProviders !== 'function') {
          writeJson(res, { ok: false, error: { code: 'llm-unavailable', message: 'llm service unavailable' } }, 503);
          return;
        }
        const providers = llm.listProviders() || [];
        const out = [];
        for (const p of providers) {
          let models = [];
          try {
            models = (await llm.listModels(p.id)) || [];
          } catch { /* provider 可能没有模型目录 */ }
          if (models.length > 0) {
            out.push({
              id: p.id,
              name: p.name || p.id,
              models: models.map((m) => ({ id: m.id, name: m.name || m.id })),
            });
          }
        }
        writeJson(res, { ok: true, value: out });
        return;
      }

      if (method === 'POST' && urlPath === `${ROUTE_PREFIX}/polish`) {
        const body = await readJsonBody(req);
        const text = typeof body.text === 'string' ? body.text : '';
        if (!text.trim()) {
          writeJson(res, { ok: false, error: { code: 'empty-input', message: 'empty text' } }, 400);
          return;
        }
        const cfg = getConfig();
        const { provider, model } = resolveRoute(body, cfg);
        const strength = normalizeChoice(body.strength || cfg.strength, STRENGTHS, 'standard');
        const mode = normalizeChoice(body.mode || cfg.mode, MODES, 'polish');
        const sessionId = typeof body.sessionId === 'string' && body.sessionId ? body.sessionId : undefined;

        const llm = getLlm();
        if (!llm || typeof llm.stream !== 'function') {
          writeJson(res, { ok: false, error: { code: 'llm-unavailable', message: 'llm service unavailable' } }, 503);
          return;
        }
        if (!provider || !model) {
          writeJson(res, { ok: false, error: { code: 'not-configured', message: 'no provider/model configured' } }, 400);
          return;
        }

        const client = clientAbortSignal(req, res);
        const key = dedupeKey(['one', provider, model, strength, mode, sessionId || '', text]);
        const entry = joinOrStart(key, (signal) =>
          runOne(llm, provider, model, text, strength, mode, sessionId, signal),
        );
        // Leaving on abort is what lets the last participant cancel the shared
        // stream instead of billing for a result nobody will read.
        const release = () => leave(key, entry);
        client.signal.addEventListener('abort', release, { once: true });

        let result;
        try {
          result = await entry.promise;
        } catch (e) {
          client.signal.removeEventListener('abort', release);
          release();
          // A client that vanished mid-generation is not an error to report; the
          // socket is already gone and there is nobody to receive the JSON.
          if (client.signal.aborted) return;
          writeJson(res, {
            ok: false,
            error: { code: 'llm-call-failed', message: e && e.message ? e.message : String(e) },
          });
          return;
        }
        client.signal.removeEventListener('abort', release);
        release();
        if (client.signal.aborted) return;
        if (result.failure) {
          writeJson(res, { ok: false, error: result.failure });
          return;
        }
        if (!result.text) {
          writeJson(res, { ok: false, error: { code: 'empty-result', message: 'model returned empty text' } });
          return;
        }
        writeJson(res, {
          ok: true,
          value: {
            text: result.text,
            usage: result.usage,
            elapsedMs: result.elapsedMs,
            provider,
            model,
            strength,
            mode,
          },
        });
        return;
      }

      if (method === 'POST' && urlPath === `${ROUTE_PREFIX}/polish/batch`) {
        const body = await readJsonBody(req);
        const text = typeof body.text === 'string' ? body.text : '';
        if (!text.trim()) {
          writeJson(res, { ok: false, error: { code: 'empty-input', message: 'empty text' } }, 400);
          return;
        }
        const cfg = getConfig();
        const { provider, model } = resolveRoute(body, cfg);
        const mode = normalizeChoice(body.mode || cfg.mode, MODES, 'polish');
        const sessionId = typeof body.sessionId === 'string' && body.sessionId ? body.sessionId : undefined;

        const llm = getLlm();
        if (!llm || typeof llm.stream !== 'function') {
          writeJson(res, { ok: false, error: { code: 'llm-unavailable', message: 'llm service unavailable' } }, 503);
          return;
        }
        if (!provider || !model) {
          writeJson(res, { ok: false, error: { code: 'not-configured', message: 'no provider/model configured' } }, 400);
          return;
        }

        const client = clientAbortSignal(req, res);
        const key = dedupeKey(['batch', provider, model, mode, sessionId || '', text]);
        const entry = joinOrStart(key, async (signal) => {
          // Sequential on purpose: three parallel calls on one route invite rate
          // limits, and the caller shows them progressively anyway.
          const variants = [];
          for (const spec of BATCH_SPECS) {
            // Stop paying the moment the caller is gone: the remaining specs
            // would each be a fresh billed completion.
            if (signal.aborted) break;
            try {
              const r = await runOne(llm, provider, model, text, spec.strength, mode, sessionId, signal);
              variants.push({
                id: spec.id,
                label: spec.label,
                strength: spec.strength,
                text: r.text,
                usage: r.usage,
                elapsedMs: r.elapsedMs,
                ...(r.failure ? { error: r.failure } : {}),
              });
            } catch (e) {
              variants.push({
                id: spec.id,
                label: spec.label,
                strength: spec.strength,
                text: '',
                elapsedMs: 0,
                error: { code: 'llm-call-failed', message: e && e.message ? e.message : String(e) },
              });
            }
          }
          return variants;
        });
        const release = () => leave(key, entry);
        client.signal.addEventListener('abort', release, { once: true });

        let variants;
        try {
          variants = await entry.promise;
        } catch (e) {
          client.signal.removeEventListener('abort', release);
          release();
          if (client.signal.aborted) return;
          writeJson(res, {
            ok: false,
            error: { code: 'llm-call-failed', message: e && e.message ? e.message : String(e) },
          });
          return;
        }
        client.signal.removeEventListener('abort', release);
        release();
        if (client.signal.aborted) return;

        const anyText = variants.some((v) => v.text);
        if (!anyText) {
          writeJson(res, { ok: false, error: { code: 'empty-result', message: 'all variants were empty' } });
          return;
        }
        writeJson(res, { ok: true, value: { variants, provider, model, mode } });
        return;
      }

      writeJson(res, { ok: false, error: { code: 'not-found', message: `unknown endpoint ${urlPath}` } }, 404);
    } catch (e) {
      const status = e && e.status ? e.status : 500;
      writeJson(res, { ok: false, error: { code: 'route-error', message: e && e.message ? e.message : String(e) } }, status);
    }
  };

  ctx.effect(() => {
    return ctx.webServer.register({ kind: 'prefix', path: ROUTE_PREFIX, handler });
  }, 'dsh-prompt-polish: routes');
}
