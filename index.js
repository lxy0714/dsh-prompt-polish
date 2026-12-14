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

/** Append one client report; never throws into the route. */
function appendClientLog(entry) {
  try {
    const f = logFile();
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify(entry) + '\n', 'utf8');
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

function isLoopbackHost(value) {
  if (!value) return false;
  const v = String(value).toLowerCase().trim();
  return (
    v.startsWith('127.0.0.1:') ||
    v.startsWith('localhost:') ||
    v === '127.0.0.1' ||
    v === 'localhost' ||
    v.startsWith('[::1]')
  );
}

function isAllowed(req) {
  try {
    const host = req.headers?.host;
    const hostValue = Array.isArray(host) ? host[0] : host;
    if (!hostValue || !isLoopbackHost(hostValue)) return false;
    const origin = req.headers?.origin;
    const originValue = Array.isArray(origin) ? origin[0] : origin;
    if (originValue === undefined) return true;
    return new URL(originValue).host.toLowerCase() === String(hostValue).trim().toLowerCase();
  } catch {
    return false;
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

        let result;
        try {
          result = await runOne(llm, provider, model, text, strength, mode, sessionId);
        } catch (e) {
          writeJson(res, {
            ok: false,
            error: { code: 'llm-call-failed', message: e && e.message ? e.message : String(e) },
          });
          return;
        }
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

        // Sequential on purpose: three parallel calls on one route invite rate
        // limits, and the caller shows them progressively anyway.
        const variants = [];
        for (const spec of BATCH_SPECS) {
          try {
            const r = await runOne(llm, provider, model, text, spec.strength, mode, sessionId);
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
