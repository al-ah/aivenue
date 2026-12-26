import { ChatHistoryItem, ToolCallState } from "..";
import { describe, expect, it } from "vitest";
import {
  MECHANICAL_SUMMARY_MARKER,
  buildMechanicalSummary,
  isMechanicalSummary,
} from "./mechanicalCompaction";

function toolState(
  id: string,
  name: string,
  args: Record<string, unknown>,
  output: string,
  status: ToolCallState["status"] = "done",
): ToolCallState {
  return {
    toolCallId: id,
    toolCall: {
      id,
      type: "function",
      function: { name, arguments: JSON.stringify(args) },
    },
    status,
    parsedArgs: args,
    output: [
      {
        icon: "document",
        name: "Result",
        description: "Result",
        content: output,
      },
    ],
  };
}

function assistantWithTools(
  content: string,
  states: ToolCallState[],
): ChatHistoryItem {
  return {
    message: {
      role: "assistant",
      content,
      toolCalls: states.map((state) => state.toolCall),
    },
    contextItems: [],
    toolCallStates: states,
  };
}

describe("mechanical compaction", () => {
  it("keeps user messages, tool activity, and recent files", () => {
    const history: ChatHistoryItem[] = [
      {
        message: { role: "user", content: "Build the login form" },
        contextItems: [],
      },
      assistantWithTools("I will read the file.", [
        toolState(
          "tc-1",
          "read_file",
          { filepath: "src/App.tsx" },
          "export const App = () => null;",
        ),
      ]),
      {
        message: { role: "user", content: "Now add validation" },
        contextItems: [],
      },
      assistantWithTools("Updating validation.", [
        toolState(
          "tc-2",
          "run_terminal_command",
          { command: "npm test" },
          "exit code 1: failed",
          "errored",
        ),
      ]),
    ];

    const summary = buildMechanicalSummary(history, {
      contextLength: 131_072,
      userBudgetPercent: 5,
      summaryBudgetPercent: 5,
      workingSetBudgetPercent: 5,
    });

    expect(isMechanicalSummary(summary)).toBe(true);
    expect(summary).toContain(MECHANICAL_SUMMARY_MARKER);
    expect(summary).toContain("## First user request");
    expect(summary).toContain("Build the login form");
    expect(summary).toContain("## Recent user messages");
    expect(summary).toContain("Now add validation");
    expect(summary).toContain("read_file(src/App.tsx)");
    expect(summary).toContain("exit code 1: failed");
    expect(summary).toContain("## Recent files");
    expect(summary).toContain("export const App = () => null;");
  });

  it("drops stale file contents after an edit and keeps edited path", () => {
    const history: ChatHistoryItem[] = [
      { message: { role: "user", content: "Fix the bug" }, contextItems: [] },
      assistantWithTools("", [
        toolState("tc-1", "read_file", { filepath: "src/a.ts" }, "OLD_CONTENT"),
      ]),
      assistantWithTools("", [
        toolState(
          "tc-2",
          "edit_existing_file",
          { filepath: "src/a.ts" },
          "Edit applied",
        ),
      ]),
    ];

    const summary = buildMechanicalSummary(history, {
      contextLength: 32_768,
      workingSetBudgetPercent: 10,
    });

    expect(summary).toContain("edited: src/a.ts");
    expect(summary).not.toContain("OLD_CONTENT");
  });

  it("merges a previous mechanical summary and keeps the first request", () => {
    const first = buildMechanicalSummary(
      [
        {
          message: { role: "user", content: "Original goal" },
          contextItems: [],
        },
        {
          message: { role: "user", content: "Second request" },
          contextItems: [],
        },
      ],
      { contextLength: 32_768 },
    );

    const history: ChatHistoryItem[] = [
      {
        message: { role: "user", content: "Original goal" },
        contextItems: [],
        conversationSummary: first,
      },
      {
        message: { role: "user", content: "Second request" },
        contextItems: [],
        conversationSummaryCutoff: true,
      },
      {
        message: { role: "user", content: "New request" },
        contextItems: [],
      },
    ];

    const merged = buildMechanicalSummary(history, {
      contextLength: 32_768,
    });

    expect(merged).toContain("Original goal");
    expect(merged).toContain("Second request");
    expect(merged).toContain("New request");
    expect(merged.match(/Original goal/g)?.length).toBe(1);
  });

  it("keeps headings inside a previous model summary", () => {
    const history: ChatHistoryItem[] = [
      {
        message: { role: "user", content: "Old" },
        contextItems: [],
        conversationSummary:
          "## 1. Conversation Overview\nBuild a login form.\n## 2. Active Development\nForm validation.",
      },
      {
        message: { role: "assistant", content: "Old answer" },
        contextItems: [],
        conversationSummaryCutoff: true,
      },
      {
        message: { role: "user", content: "New question" },
        contextItems: [],
      },
    ];

    const first = buildMechanicalSummary(history, {
      contextLength: 32_768,
    });
    expect(first).toContain("Form validation.");

    const second = buildMechanicalSummary(
      [
        {
          message: { role: "user", content: "Old" },
          contextItems: [],
          conversationSummary: first,
        },
        {
          message: { role: "assistant", content: "New question" },
          contextItems: [],
          conversationSummaryCutoff: true,
        },
        {
          message: { role: "user", content: "Later question" },
          contextItems: [],
        },
      ],
      { contextLength: 32_768 },
    );

    expect(second).toContain("Build a login form.");
    expect(second).toContain("Form validation.");
    expect(second).toContain("Later question");
  });

  it("carries a previous model summary forward", () => {
    const history: ChatHistoryItem[] = [
      {
        message: { role: "user", content: "Old" },
        contextItems: [],
        conversationSummary: "Model summary about the project",
      },
      {
        message: { role: "assistant", content: "Old answer" },
        contextItems: [],
        conversationSummaryCutoff: true,
      },
      {
        message: { role: "user", content: "New question" },
        contextItems: [],
      },
    ];

    const summary = buildMechanicalSummary(history, {
      contextLength: 32_768,
    });

    expect(summary).toContain("## Previous conversation summary");
    expect(summary).toContain("Model summary about the project");
    expect(summary).toContain("New question");
  });

  it("scales budgets with the context length", () => {
    const longMessage = "word ".repeat(5_000);
    const history: ChatHistoryItem[] = [
      { message: { role: "user", content: longMessage }, contextItems: [] },
    ];

    const small = buildMechanicalSummary(history, {
      contextLength: 8_192,
      userBudgetPercent: 10,
    });
    const large = buildMechanicalSummary(history, {
      contextLength: 131_072,
      userBudgetPercent: 10,
    });

    expect(large.length).toBeGreaterThan(small.length);
  });
});
