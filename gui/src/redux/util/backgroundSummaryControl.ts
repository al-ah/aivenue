let runCounter = 0;
let activeController: AbortController | undefined;

export interface BackgroundSummaryRequest {
  runId: number;
  controller: AbortController;
}

/**
 * Starts a new background summary request and cancels any older one.
 */
export function beginBackgroundSummaryRequest(): BackgroundSummaryRequest {
  activeController?.abort();
  const runId = ++runCounter;
  const controller = new AbortController();
  activeController = controller;
  return { runId, controller };
}

export function isCurrentBackgroundSummaryRequest(
  runId: number,
  controller: AbortController,
): boolean {
  return runId === runCounter && !controller.signal.aborted;
}

export function finishBackgroundSummaryRequest(
  runId: number,
  controller: AbortController,
): void {
  if (runId === runCounter && activeController === controller) {
    activeController = undefined;
  }
}

/**
 * Cancels the active background summary and makes sure its result is ignored.
 */
export function cancelBackgroundSummaryRequest(): void {
  runCounter++;
  activeController?.abort();
  activeController = undefined;
}
