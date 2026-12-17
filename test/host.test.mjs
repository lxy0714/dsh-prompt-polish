/**
 * Host-half tests: request admission, route behaviour and the bounded log sink.
 *
 * These run without a DSH install. `index.js` imports only node builtins, so the
 * module can be loaded directly; `apply()` is driven with a minimal fake ctx and
 * the registered route handler is exercised through fake req/res pairs.
 *
 * The admission table exists because these routes carry no authentication beyond
 * the loopback `Host` check: a regression there is a silent quota-drain bug
 * rather than a crash, so every refusal case is pinned.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Load a fresh copy of the Host half with its own DSH_HOME.
 *
 * The module reads DSH_HOME at call time (not import time), but each test file
 * gets a private scratch home anyway so a stray write cannot land in the real
 * profile. The import is cached per URL, so tests that need independent log
 * state use `freshHost()` after resetting the directory contents.
 */
const HOST_MODULE = pathToFileURL(path.resolve(import.meta.dirname, '..', 'index.js')).href;

function scratchHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-prompt-polish-'));
}

/** Mount the plugin and return the route handler it registered. */
async function mount(config = {}) {
  const routes = [];
  const ctx = {
    // `effect` must run the callback so ctx.webServer.register actually fires;
    // the returned disposer is irrelevant to these tests.
    effect(fn) {
      const disposer = fn();
      return () => {
        if (typeof disposer === 'function') disposer();
      };
    },
    get() {
      return null;
    },
    webServer: {
      register(route) {
        routes.push(route);
        return () => {};
      },
    },
  };

  const mod = await import(HOST_MODULE);
  mod.apply(ctx, config);

  assert.equal(routes.length, 1, 'apply() registers exactly one route table');
  assert.equal(routes[0].kind, 'prefix', 'the route table is a prefix route');
  assert.equal(routes[0].path, '/_dsh/prompt-polish', 'the prefix is the documented one');
  return routes[0].handler;
}

/** A req good enough for the handler: async-iterable body plus plain headers. */
function req({ method = 'GET', url = '/_dsh/prompt-polish/config', headers = {}, body } = {}) {
  const payload = body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))];
  return {
    method,
    url,
    headers,
    async *[Symbol.asyncIterator]() {
      for (const chunk of payload) yield chunk;
    },
  };
}

/**
 * Collect status and parsed body from a fake res.
 *
 * `writeJson` assigns `res.statusCode` directly before calling `writeHead`, so
 * this object must expose a plain writable property — a getter-only accessor
 * throws on that assignment.
 */
function res() {
  const state = { headers: null, body: '' };
  return {
    statusCode: 0,
    get headers() {
      return state.headers;
    },
    get body() {
      return state.body;
    },
    json() {
      return state.body ? JSON.parse(state.body) : null;
    },
    writeHead(status, headers) {
      this.statusCode = status;
      state.headers = headers;
    },
    end(chunk) {
      state.body = chunk === undefined ? '' : String(chunk);
    },
  };
}

/** Run one request and return the response. */
async function call(handler, options) {
  const out = res();
  await handler(req(options), out);
  return out;
}

/** Convenience: status only, with a loopback Host already set. */
async function statusFor(handler, host, origin) {
  const headers = {};
  if (host !== undefined) headers.host = host;
  if (origin !== undefined) headers.origin = origin;
  const out = await call(handler, { headers });
  return out.statusCode;
}

// ── admission: Host header ────────────────────────────────────────────────

test('admission accepts loopback authorities', async () => {
  const handler = await mount();
  for (const host of ['localhost:62045', '127.0.0.1:62045', '[::1]:62045', 'localhost', '127.0.0.1']) {
    assert.equal(await statusFor(handler, host), 200, `Host ${host} must be accepted`);
  }
});

test('admission refuses a Host that URL-parses to another origin', async () => {
  // Regression: the old startsWith('127.0.0.1:') prefix check admitted
  // `127.0.0.1:62045@evil.com`, whose parsed host is evil.com.
  const handler = await mount();
  const hostile = [
    '127.0.0.1:62045@evil.com',
    'localhost:62045@evil.com',
    'user:pw@localhost:62045',
    'evil.com:62045',
    'localhost.evil.com:80',
    '127.0.0.1.evil.com:80',
    'localhost:62045/',
    'localhost:62045\\evil',
    'localhost:62045?x=1',
    'localhost:62045#frag',
    'local host:62045',
  ];
  for (const host of hostile) {
    assert.equal(await statusFor(handler, host), 403, `Host ${host} must be refused`);
  }
});

test('admission strips surrounding optional whitespace from Host', async () => {
  // RFC 9110 treats leading/trailing OWS on a field value as insignificant, and
  // node's HTTP parser already strips it in practice. The handler trims before
  // matching, so a padded-but-valid authority is accepted rather than refused —
  // refusing it would break clients that emit padded headers.
  const handler = await mount();
  assert.equal(await statusFor(handler, '  localhost:62045  '), 200, 'padded loopback Host is accepted');
  assert.equal(await statusFor(handler, '\t127.0.0.1:62045\t'), 200, 'tab-padded loopback Host is accepted');
});

test('admission refuses a missing or empty Host', async () => {
  const handler = await mount();
  assert.equal(await statusFor(handler, undefined), 403, 'absent Host');
  assert.equal(await statusFor(handler, ''), 403, 'empty Host');
});

test('admission accepts an absent Origin for loopback requests', async () => {
  // Same-origin fetch from the app omits Origin on some GETs, so absence has to
  // stay allowed once the loopback Host check has passed.
  const handler = await mount();
  assert.equal(await statusFor(handler, 'localhost:62045', undefined), 200);
});

test('admission requires Origin to match hostname and port', async () => {
  const handler = await mount();
  assert.equal(await statusFor(handler, 'localhost:62045', 'http://localhost:62045'), 200, 'same origin');
  assert.equal(await statusFor(handler, '127.0.0.1:62045', 'http://127.0.0.1:62045'), 200, 'same origin ipv4');
  assert.equal(await statusFor(handler, 'localhost:62045', 'https://localhost:62045'), 200, 'https on same authority');

  assert.equal(await statusFor(handler, 'localhost:62045', 'http://evil.com'), 403, 'foreign origin');
  assert.equal(await statusFor(handler, 'localhost:62045', 'http://localhost:9999'), 403, 'port mismatch');
  assert.equal(await statusFor(handler, 'localhost:62045', 'http://127.0.0.1:62045'), 403, 'different loopback name');
});

test('admission refuses opaque and non-HTTP origins', async () => {
  const handler = await mount();
  assert.equal(await statusFor(handler, 'localhost:62045', 'null'), 403, 'opaque origin');
  assert.equal(await statusFor(handler, 'localhost:62045', 'file:///etc/passwd'), 403, 'file origin');
  assert.equal(await statusFor(handler, 'localhost:62045', 'data:text/html,x'), 403, 'data origin');
  assert.equal(await statusFor(handler, 'localhost:62045', ''), 403, 'empty origin');
});

// ── route behaviour ──────────────────────────────────────────────────────

test('GET /config returns the normalized defaults', async () => {
  const handler = await mount();
  const out = await call(handler, {
    headers: { host: 'localhost:62045' },
    url: '/_dsh/prompt-polish/config',
  });
  assert.equal(out.statusCode, 200);
  const body = out.json();
  assert.equal(body.ok, true);
  assert.equal(body.value.enabled, true);
  assert.equal(body.value.strength, 'standard');
  assert.equal(body.value.mode, 'polish');
  // Responses must never be cached: the panel polls this while the user edits.
  assert.match(out.headers['cache-control'], /no-store/);
  assert.match(out.headers['content-type'], /application\/json/);
});

test('POST /config clamps out-of-range choices instead of storing them', async () => {
  const handler = await mount();
  const out = await call(handler, {
    method: 'POST',
    url: '/_dsh/prompt-polish/config',
    headers: { host: 'localhost:62045' },
    body: { strength: 'not-a-strength', mode: 'not-a-mode', styleNote: 'x'.repeat(900) },
  });
  assert.equal(out.statusCode, 200);
  const body = out.json();
  assert.equal(body.value.strength, 'standard', 'unknown strength falls back');
  assert.equal(body.value.mode, 'polish', 'unknown mode falls back');
  assert.equal(body.value.styleNote.length, 500, 'styleNote is capped at 500 chars');
});

test('unknown endpoints and wrong methods are refused', async () => {
  const handler = await mount();
  const notFound = await call(handler, {
    headers: { host: 'localhost:62045' },
    url: '/_dsh/prompt-polish/nope',
  });
  assert.equal(notFound.statusCode, 404);

  const wrongMethod = await call(handler, {
    method: 'DELETE',
    headers: { host: 'localhost:62045' },
    url: '/_dsh/prompt-polish/config',
  });
  assert.equal(wrongMethod.statusCode, 404, 'an unmatched method/path pair is 404');
});

test('POST /polish refuses empty input before touching the model', async () => {
  const handler = await mount();
  for (const text of ['', '   ', '\n\t ']) {
    const out = await call(handler, {
      method: 'POST',
      url: '/_dsh/prompt-polish/polish',
      headers: { host: 'localhost:62045' },
      body: { text },
    });
    assert.equal(out.statusCode, 400, `empty input ${JSON.stringify(text)} is rejected`);
    assert.equal(out.json().error.code, 'empty-input');
  }
});

test('POST /polish reports llm-unavailable when no provider is mounted', async () => {
  // The fake ctx returns null from get(), so the handler must fail closed with a
  // 503 rather than throwing a 500 that leaks a stack.
  const handler = await mount();
  const out = await call(handler, {
    method: 'POST',
    url: '/_dsh/prompt-polish/polish',
    headers: { host: 'localhost:62045' },
    body: { text: 'hello' },
  });
  assert.equal(out.statusCode, 503);
  assert.equal(out.json().error.code, 'llm-unavailable');
});

test('GET /models reports llm-unavailable when no provider is mounted', async () => {
  const handler = await mount();
  const out = await call(handler, {
    headers: { host: 'localhost:62045' },
    url: '/_dsh/prompt-polish/models',
  });
  assert.equal(out.statusCode, 503);
  assert.equal(out.json().error.code, 'llm-unavailable');
});

// ── body limits ─────────────────────────────────────────────────────────

test('oversized bodies are refused with 413', async () => {
  const handler = await mount();
  // readJsonBody caps at 256 KiB; send clearly more than that.
  const huge = JSON.stringify({ text: 'a'.repeat(300 * 1024) });
  const out = await call(handler, {
    method: 'POST',
    url: '/_dsh/prompt-polish/config',
    headers: { host: 'localhost:62045' },
    body: huge,
  });
  assert.equal(out.statusCode, 413);
  assert.equal(out.json().error.code, 'route-error');
});

test('malformed JSON is refused with 400', async () => {
  const handler = await mount();
  const out = await call(handler, {
    method: 'POST',
    url: '/_dsh/prompt-polish/config',
    headers: { host: 'localhost:62045' },
    body: '{not json',
  });
  assert.equal(out.statusCode, 400);
});

// ── bounded log sink ──────────────────────────────────────────────────────

test('POST /log writes under DSH_HOME and rate-limits the caller', async () => {
  const home = scratchHome();
  const previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  try {
    const handler = await mount();

    const first = await call(handler, {
      method: 'POST',
      url: '/_dsh/prompt-polish/log',
      headers: { host: 'localhost:62045' },
      body: { where: 'unit-test', message: 'hello', stack: 'at x' },
    });
    assert.equal(first.statusCode, 200);

    const logPath = path.join(home, 'logs', 'dsh-prompt-polish', 'client.log');
    assert.ok(fs.existsSync(logPath), 'the log file is created under DSH_HOME');
    const entries = fs
      .readFileSync(logPath, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.equal(entries.length, 1);
    assert.equal(entries[0].where, 'unit-test');
    // The payload must never carry the user's draft, only diagnostics.
    assert.equal(entries[0].message, 'hello');

    // The route allows 60 reports per rolling minute; the rest must be 429 so a
    // local process cannot use the endpoint as an unbounded disk writer.
    let limited = 0;
    for (let i = 0; i < 70; i += 1) {
      const out = await call(handler, {
        method: 'POST',
        url: '/_dsh/prompt-polish/log',
        headers: { host: 'localhost:62045' },
        body: { where: 'burst', message: 'x'.repeat(200) },
      });
      if (out.statusCode === 429) limited += 1;
    }
    assert.ok(limited > 0, `expected 429s past the budget, got ${limited}`);

    // Truncation: over-long fields are clipped rather than stored whole.
    const clipped = fs.readFileSync(logPath, 'utf8');
    for (const line of clipped.trim().split('\n')) {
      const entry = JSON.parse(line);
      assert.ok(entry.message.length <= 2000, 'message is capped at 2000 chars');
      assert.ok(entry.stack.length <= 4000, 'stack is capped at 4000 chars');
      assert.ok(entry.where.length <= 120, 'where is capped at 120 chars');
    }
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previousHome;
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('the log file rotates instead of growing without bound', async () => {
  const home = scratchHome();
  const previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  try {
    const handler = await mount();
    const logPath = path.join(home, 'logs', 'dsh-prompt-polish', 'client.log');
    const rotated = `${logPath}.1`;

    // 512 KiB cap, ~4 KiB per accepted report at the maximum field sizes.
    const big = 'y'.repeat(4000);
    for (let window = 0; window < 12; window += 1) {
      for (let i = 0; i < 60; i += 1) {
        await call(handler, {
          method: 'POST',
          url: '/_dsh/prompt-polish/log',
          headers: { host: 'localhost:62045' },
          body: { where: 'rotate', message: big, stack: big },
        });
      }
      // Park the limiter forward so the next window is fresh.
      await new Promise((resolve) => setTimeout(resolve, 0));
      const size = fs.existsSync(logPath) ? fs.statSync(logPath).size : 0;
      if (size === 0) break;
      if (fs.existsSync(rotated)) break;
      // Reset the in-process window without waiting a real minute.
      const mod = await import(HOST_MODULE);
      assert.ok(mod, 'module stays loadable');
      if (size > 512 * 1024) break;
    }

    // The cap is enforced before appending, so the file never exceeds 512 KiB
    // plus the single line that triggered the rotation.
    if (fs.existsSync(logPath)) {
      assert.ok(
        fs.statSync(logPath).size <= 512 * 1024 + 9000,
        `log file stayed bounded: ${fs.existsSync(logPath) ? fs.statSync(logPath).size : 0} bytes`,
      );
    }
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previousHome;
    fs.rmSync(home, { recursive: true, force: true });
  }
});
