import test from 'node:test';
import assert from 'node:assert/strict';
import { AiClient } from '../dist/ai-client.js';
import { boardRules } from '../dist/game-rules.js';

const request = { kind: 'chess', moves: ['e4'], puzzle: false, options: { level: 'casual' } };
const nextTick = () => new Promise((resolve) => queueMicrotask(resolve));

function createWorker(options = {}) {
  const worker = {
    messages: [],
    terminated: false,
    prevented: 0,
    installedMessage: null,
    installedError: null,
    installedMessageError: null,
    currentMessage: null,
    currentError: null,
    currentMessageError: null
  };
  const prevent = () => {
    worker.prevented++;
    if (options.preventThrows) throw new Error('preventDefault failed');
  };
  const install = (key, current, fn) => {
    if (typeof fn === 'function') worker[key] = fn;
    worker[current] = fn;
  };
  Object.defineProperties(worker, {
    onmessage: {
      get() { return worker.currentMessage; },
      set(fn) { install('installedMessage', 'currentMessage', fn); }
    },
    onerror: {
      get() { return worker.currentError; },
      set(fn) { install('installedError', 'currentError', fn); }
    },
    onmessageerror: {
      get() { return worker.currentMessageError; },
      set(fn) { install('installedMessageError', 'currentMessageError', fn); }
    }
  });
  worker.postMessage = (data) => {
    if (options.sendError) throw new Error('send failed');
    worker.messages.push(data);
  };
  worker.terminate = () => {
    worker.terminated = true;
    const last = worker.messages.at(-1);
    worker.installedError?.({ message: 'late error', preventDefault: prevent });
    worker.installedMessageError?.({ preventDefault: prevent });
    worker.installedMessage?.({ data: { requestId: last ? last.requestId : 0, move: 'late' } });
  };
  worker.emit = (data) => worker.currentMessage?.({ data });
  worker.failRuntime = () => worker.currentError?.({ message: 'runtime', preventDefault: prevent });
  worker.failMessage = () => worker.currentMessageError?.({ preventDefault: prevent });
  return worker;
}

function clientWith(options) {
  const workers = [];
  const client = new AiClient(() => {
    const worker = createWorker(typeof options === 'function' ? options(workers) : options);
    workers.push(worker);
    return worker;
  });
  return { client, workers };
}

test('search ids increase and the worker receives the request unchanged', () => {
  const { client, workers } = clientWith();
  const first = client.search(request, () => 'fallback', () => {});
  const second = client.search({ kind: 'go', moves: [{ r: 1, c: 2 }], puzzle: true, options: { level: 'serious' } }, () => 'fallback', () => {});
  assert.deepEqual([first, second], [1, 2]);
  assert.equal(workers.length, 2);
  assert.deepEqual(workers[1].messages[0], {
    requestId: 2,
    kind: 'go',
    moves: [{ r: 1, c: 2 }],
    puzzle: true,
    options: { level: 'serious' }
  });
});

test('stale messages are ignored until the active request answers', async () => {
  const { client, workers } = clientWith();
  const seen = [];
  let fallbacks = 0;
  const id = client.search(request, () => { fallbacks++; return 'fallback'; }, (move) => seen.push(move));
  workers[0].emit({ requestId: id - 1, move: 'old' });
  workers[0].emit({ requestId: 999, move: 'other' });
  workers[0].emit(null);
  await nextTick();
  assert.deepEqual(seen, []);
  assert.equal(fallbacks, 0);
  workers[0].emit({ requestId: id, move: 'e5' });
  await nextTick();
  assert.deepEqual(seen, ['e5']);
  assert.equal(fallbacks, 0);
  assert.equal(workers[0].terminated, false);
});

test('cancel terminates a busy worker and drops late messages, errors and callbacks', async () => {
  const { client, workers } = clientWith();
  const seen = [];
  let fallbacks = 0;
  const id = client.search(request, () => { fallbacks++; return 'fallback'; }, (move) => seen.push(move));
  assert.doesNotThrow(() => client.cancel());
  assert.equal(workers[0].terminated, true);
  workers[0].emit({ requestId: id, move: 'e5' });
  workers[0].installedMessage?.({ data: { requestId: id, move: 'late' } });
  workers[0].installedError?.({ message: 'late', preventDefault() {} });
  await nextTick();
  assert.deepEqual(seen, []);
  assert.equal(fallbacks, 0);
  assert.doesNotThrow(() => client.cancel());
  const next = client.search(request, () => 'fallback', (move) => seen.push(move));
  assert.equal(next, 2);
  assert.equal(workers.length, 2);
  workers[1].emit({ requestId: next, move: 'd4' });
  await nextTick();
  assert.deepEqual(seen, ['d4']);
});

test('cancel after a result is accepted drops the async callback and keeps the idle worker', async () => {
  const { client, workers } = clientWith();
  const seen = [];
  const id = client.search(request, () => 'fallback', (move) => seen.push(move));
  workers[0].emit({ requestId: id, move: 'e5' });
  client.cancel();
  await nextTick();
  assert.deepEqual(seen, []);
  assert.equal(workers[0].terminated, false);
  const next = client.search(request, () => 'fallback', (move) => seen.push(move));
  assert.equal(workers.length, 1);
  workers[0].emit({ requestId: next, move: 'd4' });
  await nextTick();
  assert.deepEqual(seen, ['d4']);
});

test('a new search replaces a busy one, terminates that worker, and ignores its late events', async () => {
  const { client, workers } = clientWith();
  const seen = [];
  let firstFallbacks = 0;
  let secondFallbacks = 0;
  const first = client.search(request, () => { firstFallbacks++; return 'old'; }, (move) => seen.push(['old', move]));
  const second = client.search(request, () => { secondFallbacks++; return 'new'; }, (move) => seen.push(['new', move]));
  assert.deepEqual([first, second], [1, 2]);
  assert.equal(workers.length, 2);
  assert.equal(workers[0].terminated, true);
  assert.equal(workers[1].terminated, false);
  assert.equal(firstFallbacks, 0);
  assert.equal(secondFallbacks, 0);
  workers[0].emit({ requestId: first, move: 'stale' });
  workers[1].emit({ requestId: first, move: 'stale-on-new' });
  await nextTick();
  assert.deepEqual(seen, []);
  workers[1].emit({ requestId: second, move: 'd5' });
  await nextTick();
  assert.deepEqual(seen, [['new', 'd5']]);
  assert.equal(secondFallbacks, 0);
});

test('a finished worker is reused for the next search', async () => {
  const { client, workers } = clientWith();
  const seen = [];
  const first = client.search(request, () => { throw new Error('unused'); }, (move) => seen.push(move));
  workers[0].emit({ requestId: first, move: 'e5' });
  await nextTick();
  const second = client.search(request, () => { throw new Error('unused'); }, (move) => seen.push(move));
  assert.equal(workers.length, 1);
  assert.equal(workers[0].terminated, false);
  assert.deepEqual(workers[0].messages.map((message) => message.requestId), [first, second]);
  workers[0].emit({ requestId: first, move: 'stale' });
  workers[0].emit({ requestId: second, move: null });
  await nextTick();
  assert.deepEqual(seen, ['e5', null]);
});

test('a result callback can start the next search on the same idle worker', async () => {
  const { client, workers } = clientWith();
  const seen = [];
  client.search(request, () => 'fallback', () => {
    seen.push('first');
    client.search(request, () => 'fallback', (move) => seen.push(move));
  });
  workers[0].emit({ requestId: 1, move: 'e5' });
  await nextTick();
  assert.equal(workers.length, 1);
  assert.equal(workers[0].terminated, false);
  workers[0].emit({ requestId: 1, move: 'stale' });
  workers[0].emit({ requestId: 2, move: 'c5' });
  await nextTick();
  assert.deepEqual(seen, ['first', 'c5']);
});

test('constructor failure falls back once and does not throw', async () => {
  let factories = 0;
  let fallbacks = 0;
  const seen = [];
  const client = new AiClient(() => {
    factories++;
    throw new Error('constructor failed');
  });
  const id = client.search(request, () => { fallbacks++; return 'fallback'; }, (move) => seen.push(move));
  assert.equal(id, 1);
  assert.equal(factories, 1);
  assert.equal(fallbacks, 1);
  assert.deepEqual(seen, []);
  await nextTick();
  assert.deepEqual(seen, ['fallback']);
  assert.equal(factories, 1);
  assert.equal(fallbacks, 1);
});

test('a thrown fallback is swallowed and is not retried', async () => {
  let fallbacks = 0;
  const seen = [];
  const client = new AiClient(() => { throw new Error('constructor failed'); });
  assert.doesNotThrow(() => client.search(request, () => { fallbacks++; throw new Error('fallback failed'); }, (move) => seen.push(move)));
  await nextTick();
  assert.equal(fallbacks, 1);
  assert.deepEqual(seen, []);
});

test('send failure falls back once and the next search builds a new worker', async () => {
  const { client, workers } = clientWith((created) => ({ sendError: created.length === 0 }));
  const seen = [];
  let fallbacks = 0;
  client.search(request, () => { fallbacks++; return 'fallback'; }, (move) => seen.push(move));
  assert.equal(fallbacks, 1);
  assert.equal(workers[0].terminated, true);
  await nextTick();
  assert.deepEqual(seen, ['fallback']);
  const next = client.search(request, () => { fallbacks++; return 'again'; }, (move) => seen.push(move));
  assert.equal(workers.length, 2);
  assert.equal(fallbacks, 1);
  workers[1].emit({ requestId: next, move: 'nf3' });
  await nextTick();
  assert.deepEqual(seen, ['fallback', 'nf3']);
});

test('a runtime error falls back once even if preventDefault throws', async () => {
  const { client, workers } = clientWith({ preventThrows: true });
  const seen = [];
  let fallbacks = 0;
  const id = client.search(request, () => { fallbacks++; return 'fallback'; }, (move) => seen.push(move));
  assert.doesNotThrow(() => workers[0].failRuntime());
  assert.doesNotThrow(() => workers[0].failRuntime());
  workers[0].installedError?.({ message: 'again', preventDefault() { workers[0].prevented++; } });
  assert.equal(fallbacks, 1);
  assert.equal(workers[0].terminated, true);
  assert.ok(workers[0].prevented >= 1);
  await nextTick();
  assert.deepEqual(seen, ['fallback']);
  workers[0].emit({ requestId: id, move: 'late' });
  await nextTick();
  assert.deepEqual(seen, ['fallback']);
});

test('messageerror and an error payload each fall back once', async () => {
  const first = clientWith();
  const seen = [];
  let fallbacks = 0;
  first.client.search(request, () => { fallbacks++; return 'from-messageerror'; }, (move) => seen.push(move));
  assert.doesNotThrow(() => first.workers[0].failMessage());
  assert.doesNotThrow(() => first.workers[0].failMessage());
  await nextTick();
  assert.equal(fallbacks, 1);
  assert.equal(first.workers[0].terminated, true);
  assert.deepEqual(seen, ['from-messageerror']);

  const second = clientWith();
  const moves = [];
  let errors = 0;
  const id = second.client.search(request, () => { errors++; return 'from-payload'; }, (move) => moves.push(move));
  second.workers[0].emit({ requestId: id, error: 'search failed' });
  second.workers[0].emit({ requestId: id, error: 'again' });
  await nextTick();
  assert.equal(errors, 1);
  assert.equal(second.workers[0].terminated, true);
  assert.deepEqual(moves, ['from-payload']);
});

test('cancel or a new search inside fallback does not deliver the failed search', async () => {
  const cancelled = clientWith({ sendError: true });
  const cancelledSeen = [];
  let fallbacks = 0;
  cancelled.client.search(request, () => {
    fallbacks++;
    cancelled.client.cancel();
    return 'dropped';
  }, (move) => cancelledSeen.push(move));
  assert.equal(fallbacks, 1);
  await nextTick();
  assert.deepEqual(cancelledSeen, []);

  const replaced = clientWith((created) => ({ sendError: created.length === 0 }));
  const seen = [];
  replaced.client.search(request, () => {
    replaced.client.search(request, () => 'inner-fallback', (move) => seen.push(['second', move]));
    return 'outer-fallback';
  }, (move) => seen.push(['first', move]));
  assert.equal(replaced.workers.length, 2);
  assert.equal(replaced.workers[0].terminated, true);
  replaced.workers[1].emit({ requestId: 2, move: 'c4' });
  await nextTick();
  assert.deepEqual(seen, [['second', 'c4']]);
});

test('a throwing result callback does not fall back', async () => {
  const { client, workers } = clientWith();
  let fallbacks = 0;
  const id = client.search(request, () => { fallbacks++; return 'fallback'; }, () => { throw new Error('callback failed'); });
  workers[0].emit({ requestId: id, move: 'e5' });
  await nextTick();
  assert.equal(fallbacks, 0);
  assert.equal(workers[0].terminated, false);
});

test('the default factory opens ai-worker.js as a module worker only when searching', () => {
  const previous = globalThis.Worker;
  const seen = [];
  globalThis.Worker = class {
    constructor(url, options) {
      seen.push({ href: String(url), type: options && options.type });
    }
    postMessage() {}
    terminate() {}
  };
  try {
    const client = new AiClient();
    assert.equal(seen.length, 0);
    assert.equal(client.search(request, () => null, () => {}), 1);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].type, 'module');
    assert.match(seen[0].href, /\/ai-worker\.js$/);
  } finally {
    if (previous === undefined) delete globalThis.Worker;
    else globalThis.Worker = previous;
  }
});

test('the worker restores a position, chooses a move, and reports search errors', async () => {
  const posted = [];
  const listeners = [];
  const previousAdd = globalThis.addEventListener;
  const previousPost = globalThis.postMessage;
  globalThis.addEventListener = (type, listener) => {
    if (type === 'message') listeners.push(listener);
  };
  globalThis.postMessage = (message) => posted.push(message);
  try {
    await import('../dist/ai-worker.js');
    assert.equal(listeners.length, 1);
    assert.doesNotThrow(() => listeners[0]({ data: { requestId: 4, kind: 'tictactoe', moves: [], puzzle: false } }));
    const expected = boardRules.tictactoe.choose(boardRules.tictactoe.restore([], false));
    assert.deepEqual(posted[0], { requestId: 4, move: expected });
    assert.doesNotThrow(() => listeners[0]({ data: { requestId: 5, kind: 'missing', moves: [], puzzle: true } }));
    assert.equal(posted[1].requestId, 5);
    assert.equal(typeof posted[1].error, 'string');
    assert.equal(Object.prototype.hasOwnProperty.call(posted[1], 'move'), false);
    assert.doesNotThrow(() => listeners[0]({ data: { requestId: 6, kind: 'tictactoe', moves: [{ r: 0, c: 0 }, { r: 0, c: 0 }], puzzle: false } }));
    assert.equal(posted[2].requestId, 6);
    assert.equal(typeof posted[2].error, 'string');
  } finally {
    if (previousAdd === undefined) delete globalThis.addEventListener;
    else globalThis.addEventListener = previousAdd;
    if (previousPost === undefined) delete globalThis.postMessage;
    else globalThis.postMessage = previousPost;
  }
});
