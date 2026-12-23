import { parentPort, Worker, workerData } from 'node:worker_threads';
import { analyzeDiff } from './analyzer.js';
import { reviewData } from './formatters/html.js';
import type { ReviewData } from './formatters/html.js';
import type { AnalysisOptions } from './types.js';

interface Reply {
  result?: ReviewData;
  error?: string;
}

// Keep the synchronous CLI/API and reuse a single worker's blob cache for live
// requests. Analysis must never hold the health endpoint or a second tab open.
if (parentPort && workerData?.difforderAnalysis === true) {
  parentPort.on('message', (options: AnalysisOptions) => {
    try {
      parentPort!.postMessage({ result: reviewData(analyzeDiff(options)) });
    } catch (error) {
      parentPort!.postMessage({ error: (error as Error).message });
    }
  });
}

export class AnalysisQueue {
  private worker?: Worker;
  private tail = Promise.resolve();
  private pending = 0;
  private closed = false;

  analyze(options: AnalysisOptions, signal: AbortSignal): Promise<ReviewData> {
    if (this.pending >= 8) return Promise.reject(new Error('Review queue full. Retry in a moment.'));
    this.pending++;
    const next = this.tail.then(() => {
      if (this.closed || signal.aborted) throw new Error('Analysis canceled.');
      // Source-only tools can load the TS entrypoint without a compiled worker.
      if (import.meta.url.endsWith('.ts')) return reviewData(analyzeDiff(options));
      return this.run(options);
    });
    this.tail = next.then(() => {}, () => {}).finally(() => { this.pending--; });
    return next;
  }

  private run(options: AnalysisOptions): Promise<ReviewData> {
    const worker = this.worker ??= new Worker(new URL('./analysis-worker.js', import.meta.url), {
      execArgv: [], workerData: { difforderAnalysis: true }
    });
    return new Promise<ReviewData>((resolve, reject) => {
      const clean = () => {
        worker.off('message', reply);
        worker.off('exit', exit);
        worker.off('error', failed);
      };
      const failed = (err: Error) => {
        clean();
        this.worker = undefined;
        reject(err);
      };
      const exit = () => failed(new Error('Analysis worker stopped.'));
      const reply = (response: Reply) => {
        clean();
        if (response.result) resolve(response.result);
        else reject(new Error(response.error || 'Unable to analyze the diff.'));
      };
      worker.once('error', failed);
      worker.once('exit', exit);
      worker.once('message', reply);
      worker.postMessage(options);
    });
  }

  async close(): Promise<void> {
    this.closed = true;
    await this.worker?.terminate();
  }
}
