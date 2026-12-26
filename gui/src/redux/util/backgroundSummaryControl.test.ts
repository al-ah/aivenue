import { describe, expect, test } from "vitest";
import {
  beginBackgroundSummaryRequest,
  cancelBackgroundSummaryRequest,
  finishBackgroundSummaryRequest,
  isCurrentBackgroundSummaryRequest,
} from "./backgroundSummaryControl";

describe("background summary control", () => {
  test("cancels the previous request when a new one starts", () => {
    const first = beginBackgroundSummaryRequest();
    const second = beginBackgroundSummaryRequest();

    expect(first.controller.signal.aborted).toBe(true);
    expect(
      isCurrentBackgroundSummaryRequest(first.runId, first.controller),
    ).toBe(false);
    expect(
      isCurrentBackgroundSummaryRequest(second.runId, second.controller),
    ).toBe(true);
  });

  test("cancels the active request and ignores its result", () => {
    const request = beginBackgroundSummaryRequest();

    cancelBackgroundSummaryRequest();

    expect(request.controller.signal.aborted).toBe(true);
    expect(
      isCurrentBackgroundSummaryRequest(request.runId, request.controller),
    ).toBe(false);
  });

  test("only the current request can finish", () => {
    const first = beginBackgroundSummaryRequest();
    const second = beginBackgroundSummaryRequest();

    finishBackgroundSummaryRequest(first.runId, first.controller);
    expect(
      isCurrentBackgroundSummaryRequest(second.runId, second.controller),
    ).toBe(true);

    finishBackgroundSummaryRequest(second.runId, second.controller);
    expect(
      isCurrentBackgroundSummaryRequest(second.runId, second.controller),
    ).toBe(true);
  });
});
