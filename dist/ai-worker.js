import { boardRules } from './game-rules.js';

// Browser module worker. One message in, one result out; the client owns cancellation.
globalThis.addEventListener('message', (event) => {
  const data = event && event.data && typeof event.data === 'object' ? event.data : {};
  const requestId = data.requestId;
  try {
    const rules = boardRules[data.kind];
    if (!rules) throw new Error('unknown kind');
    const engine = rules.restore(data.moves, data.puzzle);
    const move = rules.choose(engine, data.options);
    globalThis.postMessage({ requestId, move });
  } catch (error) {
    try {
      globalThis.postMessage({ requestId, error: error && error.message ? String(error.message) : String(error) });
    } catch {
      return;
    }
  }
});
