import { ChatHistoryItem, ToolCallState } from "core";
import { describe, expect, test } from "vitest";
import sessionReducer, { setConversationSummary } from "../slices/sessionSlice";
import {
  AUTO_COMPACT_PREPARE_THRESHOLD,
  AUTO_COMPACT_THRESHOLD,
  getAutoCompactionRange,
} from "./autoCompact";
import { constructMessages } from "./constructMessages";

const TOOL_OUTPUT_ONE = "UNIQUE_TOOL_OUTPUT_ONE";
const TOOL_OUTPUT_TWO = "UNIQUE_TOOL_OUTPUT_TWO";
const CONTINUATION_TEXT = "CONTINUATION_AFTER_TOOL " + "C".repeat(6500);

function createToolCallState(
  id: string,
  name: string,
  output: string,
): ToolCallState {
  return {
    toolCallId: id,
    toolCall: {
      id,
      type: "function",
      function: {
        name,
        arguments: "{}",
      },
    },
    status: "done",
    parsedArgs: {},
    output: [
      {
        icon: "search",
        name: "Tool Result",
        description: "Result",
        content: output,
        hidden: false,
      },
    ],
  };
}

function createHistoryWithToolBoundary(): ChatHistoryItem[] {
  const firstState = createToolCallState("tc-1", "first_tool", TOOL_OUTPUT_ONE);
  const secondState = createToolCallState(
    "tc-2",
    "second_tool",
    TOOL_OUTPUT_TWO,
  );

  return [
    {
      message: {
        role: "user",
        content: "U".repeat(12000),
      },
      contextItems: [],
    },
    {
      message: {
        role: "assistant",
        content: "A".repeat(2000),
        toolCalls: [firstState.toolCall, secondState.toolCall],
      },
      contextItems: [],
      toolCallStates: [firstState, secondState],
    },
    {
      message: {
        role: "tool",
        content: TOOL_OUTPUT_ONE,
        toolCallId: "tc-1",
      },
      contextItems: [],
    },
    {
      message: {
        role: "tool",
        content: TOOL_OUTPUT_TWO,
        toolCallId: "tc-2",
      },
      contextItems: [],
    },
    {
      message: {
        role: "assistant",
        content: CONTINUATION_TEXT,
      },
      contextItems: [],
    },
  ];
}

describe("auto compaction range", () => {
  test("places the summary on the newest visible item", () => {
    const history = createHistoryWithToolBoundary();

    const range = getAutoCompactionRange({
      history,
      didPrune: false,
      contextPercentage: 0.9,
    });

    expect(range).not.toBeNull();
    expect(range!.summaryIndex).toBe(4);
    expect(range!.cutoffIndex).toBe(3);
    expect(["user", "assistant"]).toContain(
      history[range!.summaryIndex].message.role,
    );
    expect(history[range!.cutoffIndex].message.role).toBe("tool");
  });

  test("can place the summary on a user item", () => {
    const history: ChatHistoryItem[] = [
      {
        message: { role: "user", content: "U".repeat(16000) },
        contextItems: [],
      },
      {
        message: { role: "assistant", content: "A".repeat(6500) },
        contextItems: [],
      },
    ];

    const range = getAutoCompactionRange({
      history,
      didPrune: false,
      contextPercentage: 0.9,
    });

    expect(range).not.toBeNull();
    expect(range!.summaryIndex).toBe(1);
    expect(range!.cutoffIndex).toBe(0);
    expect(history[range!.summaryIndex].message.role).toBe("assistant");
  });

  test("compacts when the newest reply is smaller than the tail budget", () => {
    const history: ChatHistoryItem[] = [
      {
        message: { role: "user", content: "U".repeat(25000) },
        contextItems: [],
      },
      {
        message: { role: "assistant", content: "A".repeat(1000) },
        contextItems: [],
      },
    ];

    const range = getAutoCompactionRange({
      history,
      didPrune: false,
      contextPercentage: 0.9,
    });

    expect(range).not.toBeNull();
    expect(range!.summaryIndex).toBe(1);
    expect(range!.cutoffIndex).toBe(0);
  });

  test("summary input covers all tool outputs up to the cutoff", () => {
    const history = createHistoryWithToolBoundary();
    const range = getAutoCompactionRange({
      history,
      didPrune: false,
      contextPercentage: 0.9,
    })!;

    const prefix = history.slice(0, range.cutoffIndex + 1);
    const { messages } = constructMessages(prefix, "System", [], {});

    const toolMessages = messages.filter((m) => m.role === "tool");
    expect(toolMessages).toHaveLength(2);
    expect(toolMessages[0].content).toContain(TOOL_OUTPUT_ONE);
    expect(toolMessages[1].content).toContain(TOOL_OUTPUT_TWO);
  });

  test("keeps no tool output between the summary carrier and continuation lost", () => {
    const history = createHistoryWithToolBoundary();
    const range = getAutoCompactionRange({
      history,
      didPrune: false,
      contextPercentage: 0.9,
    })!;

    // This matches streamNormalInput: the summary request is built from the
    // prefix before the summary is attached to the carrier item.
    const summaryInput = constructMessages(
      history.slice(0, range.cutoffIndex + 1),
      "System",
      [],
      {},
    );
    const summarizedToolContent = summaryInput.messages
      .filter((m) => m.role === "tool")
      .map((m) => m.content)
      .join("\n");
    expect(summarizedToolContent).toContain(TOOL_OUTPUT_ONE);
    expect(summarizedToolContent).toContain(TOOL_OUTPUT_TWO);

    const summary = "SUMMARY_COVERS_TOOL_OUTPUTS";
    const updatedState = sessionReducer(
      { history } as any,
      setConversationSummary({
        index: range.summaryIndex,
        cutoffIndex: range.cutoffIndex,
        summary,
      }),
    );

    const updatedHistory = updatedState.history as ChatHistoryItem[];
    expect(updatedHistory[range.summaryIndex].message.role).toBe("assistant");
    expect(updatedHistory[range.summaryIndex].conversationSummary).toBe(
      summary,
    );
    expect(range.summaryIndex).toBeGreaterThan(range.cutoffIndex);
    expect(updatedHistory[range.cutoffIndex].conversationSummaryCutoff).toBe(
      true,
    );

    // The next turn starts after the summarized range and keeps continuation.
    const rebuilt = constructMessages(updatedHistory, "System", [], {});
    expect(rebuilt.messages[0].role).toBe("system");
    expect(rebuilt.messages[0].content).toContain(summary);
    expect(rebuilt.messages[1].role).toBe("assistant");
    expect(rebuilt.messages[1].content).toContain("CONTINUATION_AFTER_TOOL");
  });
});

describe("auto compaction triggers and guards", () => {
  const largeHistory = (): ChatHistoryItem[] => [
    {
      message: { role: "user", content: "U".repeat(16000) },
      contextItems: [],
    },
    {
      message: { role: "assistant", content: "A".repeat(6000) },
      contextItems: [],
    },
  ];

  test("compacts after the idle limit even below the size threshold", () => {
    const base = {
      history: largeHistory(),
      didPrune: false,
      contextPercentage: 0.2,
      idleThresholdMs: 5 * 60_000,
    };
    expect(getAutoCompactionRange({ ...base, idleMs: 4 * 60_000 })).toBeNull();
    expect(
      getAutoCompactionRange({ ...base, idleMs: 5 * 60_000 }),
    ).not.toBeNull();
  });

  test("the idle trigger is off without a limit", () => {
    expect(
      getAutoCompactionRange({
        history: largeHistory(),
        didPrune: false,
        contextPercentage: 0.2,
        idleMs: 60 * 60_000,
      }),
    ).toBeNull();
  });

  test("prepares at a lower context threshold than compaction", () => {
    expect(AUTO_COMPACT_PREPARE_THRESHOLD).toBeLessThan(AUTO_COMPACT_THRESHOLD);
    expect(
      getAutoCompactionRange({
        history: largeHistory(),
        didPrune: false,
        contextPercentage: 0.5,
        threshold: AUTO_COMPACT_PREPARE_THRESHOLD,
      }),
    ).not.toBeNull();
    expect(
      getAutoCompactionRange({
        history: largeHistory(),
        didPrune: false,
        contextPercentage: 0.5,
      }),
    ).toBeNull();
  });

  test("blocks repeated compaction until enough new content arrives", () => {
    const withSummary = (tailChars: number): ChatHistoryItem[] => [
      {
        message: { role: "user", content: "old" },
        contextItems: [],
        conversationSummary: "summary",
        conversationSummaryCutoff: true,
        conversationSummaryTailChars: tailChars,
      },
      {
        message: { role: "user", content: "U".repeat(16000) },
        contextItems: [],
      },
      {
        message: { role: "assistant", content: "A".repeat(6000) },
        contextItems: [],
      },
    ];
    expect(
      getAutoCompactionRange({
        history: withSummary(3000),
        didPrune: false,
        contextPercentage: 0.9,
      }),
    ).toBeNull();
    expect(
      getAutoCompactionRange({
        history: withSummary(2000),
        didPrune: false,
        contextPercentage: 0.9,
      }),
    ).not.toBeNull();
  });

  test("skips compaction that leaves too much of the conversation", () => {
    const history: ChatHistoryItem[] = [
      {
        message: { role: "user", content: "U".repeat(3000) },
        contextItems: [],
      },
      {
        message: { role: "assistant", content: "A".repeat(17000) },
        contextItems: [],
      },
    ];
    expect(
      getAutoCompactionRange({
        history,
        didPrune: false,
        contextPercentage: 0.9,
      }),
    ).toBeNull();
  });

  test("stores the kept tail size and clears a prepared summary", () => {
    const history = largeHistory();
    const state = sessionReducer(
      {
        history,
        preparedSummary: {
          summary: "prepared",
          summaryIndex: 0,
          cutoffIndex: 0,
          summaryMessageId: "a",
          cutoffMessageId: "a",
          activeChars: 22000,
        },
      } as any,
      setConversationSummary({
        index: 0,
        cutoffIndex: 0,
        summary: "fresh",
        tailChars: 6000,
      }),
    );
    expect(state.history[0].conversationSummary).toBe("fresh");
    expect(state.history[0].conversationSummaryTailChars).toBe(6000);
    expect(state.preparedSummary).toBeUndefined();
  });

  test("the size and prune triggers can be turned off", () => {
    const history = largeHistory();
    expect(
      getAutoCompactionRange({
        history,
        didPrune: true,
        contextPercentage: 0.9,
        sizeTrigger: false,
        pruneTrigger: false,
      }),
    ).toBeNull();
    expect(
      getAutoCompactionRange({
        history,
        didPrune: false,
        contextPercentage: 0.9,
        sizeTrigger: false,
      }),
    ).toBeNull();
    expect(
      getAutoCompactionRange({
        history,
        didPrune: true,
        contextPercentage: 0.1,
        pruneTrigger: false,
      }),
    ).toBeNull();
    expect(
      getAutoCompactionRange({
        history,
        didPrune: true,
        contextPercentage: 0.1,
        pruneTrigger: true,
      }),
    ).not.toBeNull();
  });

  test("the idle trigger still works when both other triggers are off", () => {
    expect(
      getAutoCompactionRange({
        history: largeHistory(),
        didPrune: true,
        contextPercentage: 0.9,
        sizeTrigger: false,
        pruneTrigger: false,
        idleMs: 5 * 60_000,
        idleThresholdMs: 5 * 60_000,
      }),
    ).not.toBeNull();
  });

  test("uses the configured context threshold", () => {
    const history = largeHistory();
    expect(
      getAutoCompactionRange({
        history,
        didPrune: false,
        contextPercentage: 0.6,
        threshold: 0.55,
      }),
    ).not.toBeNull();
    expect(
      getAutoCompactionRange({
        history,
        didPrune: false,
        contextPercentage: 0.6,
        threshold: 0.8,
      }),
    ).toBeNull();
  });
});
