import { runDirectStreaming } from './appleHealthManager';
import { ImportProgressUpdate } from './types';

let currentAbortController: AbortController | null = null;

self.onmessage = async (e: MessageEvent) => {
  const { type, file } = e.data || {};

  if (type === 'CANCEL') {
    if (currentAbortController) {
      currentAbortController.abort();
      currentAbortController = null;
    }
    return;
  }

  if (type === 'START_IMPORT') {
    if (!(file instanceof File)) {
      self.postMessage({ type: 'ERROR', error: 'Invalid file provided to worker' });
      return;
    }

    currentAbortController = new AbortController();
    const abortSignal = currentAbortController.signal;

    let lastProgressPostTime = 0;
    let lastStage: ImportProgressUpdate['stage'] | null = null;

    const reportProgress = (update: ImportProgressUpdate) => {
      const now = performance.now();
      const force = update.stage !== lastStage || update.progressPct >= 98;
      if (force || now - lastProgressPostTime > 80) {
        lastProgressPostTime = now;
        lastStage = update.stage;
        self.postMessage({ type: 'PROGRESS', payload: update });
      }
    };

    try {
      const normalized = await runDirectStreaming(file, reportProgress, abortSignal);
      self.postMessage({ type: 'SUCCESS', payload: normalized });
    } catch (err: any) {
      if (abortSignal.aborted) {
        self.postMessage({ type: 'ABORTED' });
      } else {
        self.postMessage({ type: 'ERROR', error: err?.message || 'Failed to parse Apple Health export' });
      }
    } finally {
      currentAbortController = null;
    }
  }
};
