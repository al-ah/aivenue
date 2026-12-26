import { ILLM } from "..";
import { describe, expect, it, vi } from "vitest";
import {
  compactConversation,
  summarizeChatHistory,
} from "./conversationCompaction";
import { MECHANICAL_SUMMARY_MARKER } from "./mechanicalCompaction";

function createSession() {
  return {
    sessionId: "session-1",
    title: "Test",
    history: [
      {
        message: { role: "user", content: "First request" },
        contextItems: [],
      },
      {
        message: { role: "assistant", content: "First answer" },
        contextItems: [],
      },
    ],
  };
}

function hangingModel(): ILLM {
  return {
    chat: vi.fn(
      (_messages: unknown, signal: AbortSignal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    ),
  } as unknown as ILLM;
}

describe("conversation compaction timeout and cancellation", () => {
  it("falls back to the mechanical summary when a hybrid model call times out", async () => {
    const session = createSession();
    const historyManager = {
      load: vi.fn(() => session),
      save: vi.fn(),
    };
    const timeoutController = new AbortController();
    setTimeout(() => timeoutController.abort(), 5);

    await compactConversation({
      sessionId: session.sessionId,
      index: 1,
      historyManager: historyManager as any,
      currentModel: hangingModel(),
      mode: "hybrid",
      fallbackToMechanical: true,
      mechanicalOptions: { contextLength: 32_768 },
      signal: timeoutController.signal,
      cancellationSignal: new AbortController().signal,
    });

    expect(historyManager.save).toHaveBeenCalledTimes(1);
    const saved = historyManager.save.mock.calls[0][0];
    expect(saved.history[1].conversationSummary).toContain(
      MECHANICAL_SUMMARY_MARKER,
    );
    expect(saved.history[1].conversationSummary).toContain("First request");
  });

  it("does not save or fall back when compaction is cancelled", async () => {
    const session = createSession();
    const historyManager = {
      load: vi.fn(() => session),
      save: vi.fn(),
    };
    const cancellationController = new AbortController();
    setTimeout(() => cancellationController.abort(), 5);

    await expect(
      compactConversation({
        sessionId: session.sessionId,
        index: 1,
        historyManager: historyManager as any,
        currentModel: hangingModel(),
        mode: "hybrid",
        fallbackToMechanical: true,
        mechanicalOptions: { contextLength: 32_768 },
        signal: cancellationController.signal,
        cancellationSignal: cancellationController.signal,
      }),
    ).rejects.toThrow();

    expect(historyManager.save).not.toHaveBeenCalled();
  });

  it("rejects a model summary that returns only whitespace", async () => {
    const model = {
      chat: vi.fn(async () => ({ role: "assistant", content: "   " })),
    } as unknown as ILLM;

    await expect(
      summarizeChatHistory(
        [
          {
            message: { role: "user", content: "Hello" },
            contextItems: [],
          },
        ],
        model,
      ),
    ).rejects.toThrow("empty");
  });
});
