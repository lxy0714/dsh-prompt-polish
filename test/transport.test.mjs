/**
 * Behaviour tests for the two transport-level guarantees added in v1.2.0:
 * request cancellation reaches the model stream, and identical concurrent
 * requests share one billed completion.
 *
 * These mount the Host half with a stub `llm` service so the assertions are
 * about the plugin's own plumbing, not about any provider.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HOST_MODULE = pathToFileURL(path.resolve(import.meta.dirname, '..', 'index.js')).href;

/**
 * Mount with a stub llm service.
 *
 * `stream` records every call and yields `chunks` before finishing. `onStart`
 * lets a test observe/steer the stream (for example to wait for an abort).
 */
async function mountWithLlm(options = {}) {
  const calls = [];
  const llm = {
    listProviders() {
      return [{ id: 'test-provider', name: 'Test' }];
    },
    async listModels() {
      return [{ id: 'test-model', name: 'Test Model' }];
    },
    stream(request) {
      const call = { request, signal: request.signal, aborted: false };
      calls.push(call);
      return (async function* () {
        // Honour cancellation the way a real adapter does: stop yielding.
        if (request.signal) {
          request.signal.addEventListener('abort', () => { call.aborted = true; }, { once: true });
        }
        for (const chunk of options.chunks ?? [{ type: 'text-delta', text: 'polished text' }]) {
          if (request.signal?.aborted) return;
          if (options.delayMs) await new Promise((r) => setTimeout(r, options.delayMs));
          yield chunk;
        }
        yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 20 } };
        yield { type: 'finish', reason: { kind: 'stop' } };
      })();
    },
  };

  const routes = [];
  const ctx = {
    effect(fn) {
      const disposer = fn();
      return () => {
        if (typeof disposer === 'function') disposer();
      };
    },
    get(name) {
      if (name === 'llm') return llm;
      if (name === 'agentDefaultModel') {
        return { currentSelection: () => ({ provider: 'test-provider', model: 'test-model' }) };
      }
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
  mod.apply(ctx, { followSession: true });
  assert.equal(routes.length, 1);
  return { handler: routes[0].handler, calls };
}

/** Event-emitting fake response so 'close' can be triggered from a test. */
function res() {
  const listeners = new Map();
  const state = { headers: null, body: '', ended: false };
  return {
    statusCode: 0,
    get headers() {
      return state.headers;
    },
    get body() {
      return state.body;
    },
    get ended() {
      return state.ended;
    },
    json() {
      return state.body ? JSON.parse(state.body) : null;
    },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(fn);
      return this;
    },
    emit(event) {
      for (const fn of listeners.get(event) ?? []) fn();
    },
    writeHead(status, headers) {
      this.statusCode = status;
      state.headers = headers;
    },
    end(chunk) {
      state.ended = true;
      state.body = chunk === undefined ? '' : String(chunk);
    },
  };
}

function req(body, url = '/_dsh/prompt-polish/polish') {
  const payload = [Buffer.from(JSON.stringify(body))];
  const listeners = new Map();
  return {
    method: 'POST',
    url,
    headers: { host: 'localhost:62045' },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(fn);
      return this;
    },
    emit(event) {
      for (const fn of listeners.get(event) ?? []) fn();
    },
    async *[Symbol.asyncIterator]() {
      for (const chunk of payload) yield chunk;
    },
  };
}

/**
 * Drive one request and hand back the response object.
 *
 * The route handler writes into `res` and returns undefined, so a test must
 * inspect the response it passed in — awaiting the handler yields nothing.
 */
async function run(handler, request) {
  const response = res();
  await handler(request, response);
  return response;
}

test('the model stream receives an abort signal', async () => {
  const { handler, calls } = await mountWithLlm();
  const out = await run(handler, req({ text: 'draft' }));
  assert.equal(out.statusCode, 200, 'the happy path still completes');
  assert.equal(calls.length, 1, 'exactly one model call');
  assert.ok(calls[0].signal, 'the request carries a signal so it can be cancelled');
  assert.equal(calls[0].signal.aborted, false, 'the signal is not pre-aborted');
});

test('closing the response aborts the in-flight generation', async () => {
  const { handler, calls } = await mountWithLlm({
    delayMs: 40,
    chunks: [
      { type: 'text-delta', text: 'a' },
      { type: 'text-delta', text: 'b' },
      { type: 'text-delta', text: 'c' },
    ],
  });
  const request = req({ text: 'draft' });
  const response = res();

  const running = handler(request, response);
  // Give the handler a tick to reach the stream, then simulate a closed panel.
  await new Promise((r) => setTimeout(r, 5));
  response.emit('close');
  await running;

  assert.equal(calls.length, 1, 'one model call was started');
  assert.equal(calls[0].signal.aborted, true, 'the client going away aborted the stream');
  assert.equal(response.ended, false, 'no JSON is written to a closed socket');
});

test('identical concurrent requests share one billed completion', async () => {
  const { handler, calls } = await mountWithLlm({ delayMs: 30 });
  const body = { text: 'same draft', strength: 'standard', mode: 'polish' };

  const [a, b] = await Promise.all([run(handler, req(body)), run(handler, req(body))]);

  assert.equal(calls.length, 1, 'the second identical request joined the first');
  assert.equal(a.statusCode, 200);
  assert.equal(b.statusCode, 200);
  assert.equal(a.json().value.text, b.json().value.text, 'both callers see the same result');
});

test('different drafts still cost separate completions', async () => {
  const { handler, calls } = await mountWithLlm({ delayMs: 10 });

  await Promise.all([
    run(handler, req({ text: 'first draft' })),
    run(handler, req({ text: 'second draft' })),
  ]);

  assert.equal(calls.length, 2, 'distinct input is never deduplicated');
});

test('different strength or mode is not deduplicated', async () => {
  const { handler, calls } = await mountWithLlm({ delayMs: 10 });

  await Promise.all([
    run(handler, req({ text: 'x', strength: 'light', mode: 'polish' })),
    run(handler, req({ text: 'x', strength: 'thorough', mode: 'polish' })),
    run(handler, req({ text: 'x', strength: 'light', mode: 'concise' })),
  ]);

  assert.equal(calls.length, 3, 'route-affecting options are part of the dedupe key');
});

test('a sequential repeat after completion calls the model again', async () => {
  const { handler, calls } = await mountWithLlm();

  await run(handler, req({ text: 'repeat me' }));
  await run(handler, req({ text: 'repeat me' }));

  assert.equal(calls.length, 2, 'in-flight entries are cleared once settled');
});

test('batch stops issuing specs once the caller has gone', async () => {
  const { handler, calls } = await mountWithLlm({ delayMs: 40 });
  const request = req({ text: 'batch draft' }, '/_dsh/prompt-polish/polish/batch');
  const response = res();

  const running = handler(request, response);
  await new Promise((r) => setTimeout(r, 10));
  response.emit('close');
  await running;

  // The first spec is already running; the remaining two must never start, since
  // each one is a separately billed completion.
  assert.ok(calls.length < 3, `batch stopped early (calls=${calls.length})`);
  assert.equal(response.ended, false, 'nothing is written back to a closed socket');
});
