function defaultWorker() {
  return new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
}

function asFunction(fn) {
  return typeof fn === 'function' ? fn : () => {};
}

// Interruptible AI move search. A newer search or cancel() drops every older result.
export class AiClient {
  #createWorker;
  #worker = null;
  #token = null;
  #job = null;
  #seq = 0;
  #generation = 0;
  #busy = false;

  constructor(createWorker) {
    this.#createWorker = createWorker ?? defaultWorker;
  }

  search(request, fallback, onResult) {
    const id = ++this.#seq;
    const generation = ++this.#generation;
    if (this.#job && !this.#job.settled) this.#job.settled = true;
    const job = {
      id,
      generation,
      settled: false,
      fallback: asFunction(fallback),
      onResult: asFunction(onResult)
    };
    this.#job = job;
    if (this.#busy) this.#stopWorker();
    this.#busy = true;
    const source = request && typeof request === 'object' ? request : {};
    try {
      this.#ensureWorker().postMessage({
        requestId: id,
        kind: source.kind,
        moves: source.moves,
        puzzle: source.puzzle,
        options: source.options
      });
    } catch {
      this.#fail(job);
    }
    return id;
  }

  cancel() {
    this.#generation++;
    const job = this.#job;
    this.#job = null;
    if (job) job.settled = true;
    if (!this.#busy) return;
    this.#busy = false;
    this.#stopWorker();
  }

  #ensureWorker() {
    if (this.#worker) return this.#worker;
    const worker = this.#createWorker();
    const token = {};
    this.#token = token;
    this.#worker = worker;
    worker.onmessage = (event) => {
      if (this.#token !== token) return;
      try { this.#onMessage(event); }
      catch { this.#fail(this.#job); }
    };
    worker.onerror = (event) => {
      if (this.#token !== token) return;
      this.#silence(event);
      this.#onWorkerBroken();
    };
    worker.onmessageerror = (event) => {
      if (this.#token !== token) return;
      this.#silence(event);
      this.#onWorkerBroken();
    };
    return worker;
  }

  #onMessage(event) {
    const job = this.#job;
    if (!job || job.settled) return;
    const data = event && event.data;
    if (!data || typeof data !== 'object') return;
    if (data.requestId !== job.id) return;
    if (!Object.prototype.hasOwnProperty.call(data, 'move')) {
      this.#fail(job);
      return;
    }
    this.#succeed(job, data.move);
  }

  #onWorkerBroken() {
    const job = this.#job;
    if (job && !job.settled) this.#fail(job);
    else if (this.#worker) this.#stopWorker();
  }

  #succeed(job, move) {
    if (!job || job.settled || this.#job !== job) return;
    job.settled = true;
    this.#busy = false;
    if (this.#job === job) this.#job = null;
    this.#deliver(job, move);
  }

  #fail(job) {
    if (!job || job.settled || this.#job !== job) return;
    job.settled = true;
    this.#busy = false;
    this.#stopWorker();
    let move;
    try {
      move = job.fallback();
    } catch {
      if (this.#job === job) this.#job = null;
      return;
    }
    if (this.#job !== job || job.generation !== this.#generation) return;
    this.#job = null;
    this.#deliver(job, move);
  }

  #deliver(job, move) {
    const generation = job.generation;
    queueMicrotask(() => {
      if (generation !== this.#generation) return;
      try { job.onResult(move); }
      catch { /* Already chose a move; a throwing callback must not fall back again. */ }
    });
  }

  #stopWorker() {
    const worker = this.#worker;
    this.#worker = null;
    this.#token = {};
    if (!worker) return;
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    try { worker.terminate(); }
    catch { /* The worker is already unusable. */ }
  }

  #silence(event) {
    try { if (event && typeof event.preventDefault === 'function') event.preventDefault(); }
    catch { /* Keep the failure inside the one fallback. */ }
  }
}
