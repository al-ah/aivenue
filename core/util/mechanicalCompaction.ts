import type { ChatHistoryItem, ChatMessage } from "..";
import { BuiltInToolNames } from "../tools/builtIn";
import { findConversationSummaryCutoff } from "./conversationSummary";
import { renderChatMessage } from "./messageContent";

export const MECHANICAL_SUMMARY_MARKER = "<!-- aivenue-mechanical-summary -->";
export const MECHANICAL_CHARS_PER_TOKEN = 4;
export const DEFAULT_MECHANICAL_CONTEXT_TOKENS = 32_768;
export const DEFAULT_MECHANICAL_USER_BUDGET_PERCENT = 10;
export const DEFAULT_MECHANICAL_SUMMARY_BUDGET_PERCENT = 6;
export const DEFAULT_MECHANICAL_WORKING_SET_PERCENT = 8;

const FIRST_USER_SHARE = 0.4;
const PREVIOUS_MODEL_SUMMARY_SHARE = 0.5;
const FILE_OPS_SHARE = 0.2;
const TOOL_ACTIVITY_SHARE = 0.45;
const MAX_ENTRY_CHARS = 4_000;
const MAX_TOOL_RESULT_CHARS = 160;
const MAX_TOOL_ARGS_CHARS = 140;

const READ_TOOL_NAMES = new Set<string>([
  BuiltInToolNames.ReadFile,
  BuiltInToolNames.ReadFileRange,
  BuiltInToolNames.ReadCurrentlyOpenFile,
]);
const EDIT_TOOL_NAMES = new Set<string>([
  BuiltInToolNames.EditExistingFile,
  BuiltInToolNames.SingleFindAndReplace,
  BuiltInToolNames.MultiEdit,
  BuiltInToolNames.CreateNewFile,
]);

export interface MechanicalCompactionOptions {
  /** Model context window in tokens. Budgets are percentages of it. */
  contextLength?: number;
  /** Share of context reserved for user messages (default 10%). */
  userBudgetPercent?: number;
  /** Share of context reserved for tool/assistant summary (default 6%). */
  summaryBudgetPercent?: number;
  /** Share of context reserved for recent file contents (default 8%). */
  workingSetBudgetPercent?: number;
  /** Include recent read file contents in the summary. Defaults to true. */
  keepRecentFiles?: boolean;
}

export function isMechanicalSummary(summary: string | undefined): boolean {
  return !!summary?.includes(MECHANICAL_SUMMARY_MARKER);
}

function clampPercent(
  value: number | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function resolveBudgetChars(contextLength: number, percent: number): number {
  return Math.max(
    500,
    Math.floor(contextLength * MECHANICAL_CHARS_PER_TOKEN * (percent / 100)),
  );
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function truncateLine(text: string, maxChars: number): string {
  const clean = collapseWhitespace(text);
  if (clean.length <= maxChars) {
    return clean;
  }
  if (maxChars <= 1) {
    return clean.slice(0, Math.max(0, maxChars));
  }
  return `${clean.slice(0, maxChars - 1)}…`;
}

function truncateHeadTail(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) {
    return clean;
  }
  if (maxChars <= 40) {
    return clean.slice(0, Math.max(0, maxChars));
  }
  const marker = "\n…[truncated]…\n";
  const available = maxChars - marker.length;
  const head = Math.floor(available * 0.8);
  const tail = available - head;
  return `${clean.slice(0, head)}${marker}${tail > 0 ? clean.slice(-tail) : ""}`;
}

function safeParseJson(raw: unknown): Record<string, unknown> | undefined {
  if (typeof raw !== "string" || !raw.trim()) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return undefined;
}

interface ParsedMechanicalSummary {
  firstUser?: string;
  userEntries: string[];
  fileOps: string[];
  toolEntries: string[];
  assistantEntries: string[];
  recentFiles: { path: string; content: string }[];
  previousModelSummary?: string;
}

const MECHANICAL_SECTION_HEADINGS = new Set([
  "First user request",
  "Recent user messages",
  "File operations",
  "Recent files",
  "Tool activity",
  "Assistant progress",
  "Previous conversation summary",
]);

function isMechanicalSectionHeading(line: string): boolean {
  return (
    line.startsWith("## ") &&
    MECHANICAL_SECTION_HEADINGS.has(line.slice(3).trim())
  );
}

function emptyParsedSummary(): ParsedMechanicalSummary {
  return {
    userEntries: [],
    fileOps: [],
    toolEntries: [],
    assistantEntries: [],
    recentFiles: [],
  };
}

function parseMechanicalSummary(summary: string): ParsedMechanicalSummary {
  if (!isMechanicalSummary(summary)) {
    return {
      ...emptyParsedSummary(),
      previousModelSummary: summary.trim() || undefined,
    };
  }

  const parsed = emptyParsedSummary();
  const lines = summary.split(/\r?\n/);
  let section = "";
  let currentFile: { path: string; lines: string[] } | undefined;
  let inFence = false;

  const finishFile = () => {
    if (currentFile) {
      parsed.recentFiles.push({
        path: currentFile.path,
        content: currentFile.lines.join("\n").trim(),
      });
      currentFile = undefined;
    }
  };

  for (const line of lines) {
    if (section === "Recent files") {
      if (!inFence && line.startsWith("### ")) {
        finishFile();
        currentFile = { path: line.slice(4).trim(), lines: [] };
        continue;
      }
      if (currentFile) {
        if (line.trim() === "````") {
          inFence = !inFence;
          continue;
        }
        if (inFence || !isMechanicalSectionHeading(line)) {
          currentFile.lines.push(line);
          continue;
        }
      }
    }

    if (isMechanicalSectionHeading(line)) {
      finishFile();
      inFence = false;
      section = line.slice(3).trim();
      continue;
    }

    if (section === "First user request") {
      parsed.firstUser = parsed.firstUser
        ? `${parsed.firstUser}\n${line}`
        : line;
    } else if (section === "Previous conversation summary") {
      parsed.previousModelSummary = parsed.previousModelSummary
        ? `${parsed.previousModelSummary}\n${line}`
        : line;
    } else if (line.startsWith("- ")) {
      const entry = line.slice(2).trim();
      if (!entry) {
        continue;
      }
      if (section === "Recent user messages") {
        parsed.userEntries.push(entry);
      } else if (section === "File operations") {
        parsed.fileOps.push(entry);
      } else if (section === "Tool activity") {
        parsed.toolEntries.push(entry);
      } else if (section === "Assistant progress") {
        parsed.assistantEntries.push(entry);
      }
    }
  }
  finishFile();

  if (parsed.firstUser) {
    parsed.firstUser = parsed.firstUser.trim();
  }
  if (parsed.previousModelSummary) {
    parsed.previousModelSummary = parsed.previousModelSummary.trim();
  }
  return parsed;
}

function uniqueEntries(
  entries: string[],
  maxChars = MAX_ENTRY_CHARS,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of entries) {
    const text = truncateLine(entry, maxChars);
    if (!text || seen.has(text)) {
      continue;
    }
    seen.add(text);
    result.push(text);
  }
  return result;
}

function takeEntries(entries: string[], budgetChars: number): string[] {
  const result: string[] = [];
  let used = 0;
  for (const entry of entries) {
    const separator = result.length > 0 ? 1 : 0;
    const remaining = budgetChars - used - separator;
    if (remaining <= 8) {
      break;
    }
    const text =
      entry.length <= remaining
        ? entry
        : `${entry.slice(0, Math.max(1, remaining - 1))}…`;
    result.push(text);
    used += text.length + separator;
  }
  return result;
}

function escapeFence(content: string): string {
  return content.replace(/````/g, "`\u200b```");
}

function renderMechanicalSummary(
  parsed: ParsedMechanicalSummary,
  budgets: {
    userBudgetChars: number;
    summaryBudgetChars: number;
    workingSetBudgetChars: number;
    keepRecentFiles: boolean;
  },
): string {
  const sections: string[] = [];
  const firstUser = parsed.firstUser?.trim();
  const userEntries = uniqueEntries(parsed.userEntries);
  const firstUserText = firstUser
    ? truncateHeadTail(
        firstUser,
        Math.floor(budgets.userBudgetChars * FIRST_USER_SHARE),
      )
    : "";
  const remainingUserBudget = Math.max(
    0,
    budgets.userBudgetChars - firstUserText.length,
  );
  const selectedUserEntries = takeEntries(userEntries, remainingUserBudget);

  if (firstUserText) {
    sections.push(`## First user request\n\n${firstUserText}`);
  }
  if (selectedUserEntries.length > 0) {
    sections.push(
      `## Recent user messages\n\n${selectedUserEntries
        .map((entry) => `- ${entry}`)
        .join("\n")}`,
    );
  }

  let summaryBudget = budgets.summaryBudgetChars;
  if (parsed.previousModelSummary) {
    const limit = Math.floor(
      budgets.summaryBudgetChars * PREVIOUS_MODEL_SUMMARY_SHARE,
    );
    const text = truncateHeadTail(parsed.previousModelSummary, limit);
    if (text) {
      sections.push(`## Previous conversation summary\n\n${text}`);
    }
    summaryBudget -= text.length;
  }

  const fileOps = takeEntries(
    uniqueEntries(parsed.fileOps),
    Math.floor(summaryBudget * FILE_OPS_SHARE),
  );
  if (fileOps.length > 0) {
    sections.push(
      `## File operations\n\n${fileOps.map((entry) => `- ${entry}`).join("\n")}`,
    );
  }

  const toolEntries = takeEntries(
    uniqueEntries(parsed.toolEntries),
    Math.floor(summaryBudget * TOOL_ACTIVITY_SHARE),
  );
  if (toolEntries.length > 0) {
    sections.push(
      `## Tool activity\n\n${toolEntries
        .map((entry) => `- ${entry}`)
        .join("\n")}`,
    );
  }

  const assistantEntries = takeEntries(
    uniqueEntries(parsed.assistantEntries),
    Math.floor(summaryBudget * (1 - FILE_OPS_SHARE - TOOL_ACTIVITY_SHARE)),
  );
  if (assistantEntries.length > 0) {
    sections.push(
      `## Assistant progress\n\n${assistantEntries
        .map((entry) => `- ${entry}`)
        .join("\n")}`,
    );
  }

  if (
    budgets.keepRecentFiles &&
    budgets.workingSetBudgetChars > 100 &&
    parsed.recentFiles.length > 0
  ) {
    const fileSections: string[] = [];
    let remaining = budgets.workingSetBudgetChars;
    for (const file of parsed.recentFiles) {
      if (remaining < 120) {
        break;
      }
      const heading = `### ${file.path}\n\`\`\`\`\n`;
      const footer = "\n````";
      const overhead = heading.length + footer.length;
      if (overhead >= remaining) {
        break;
      }
      const content = truncateHeadTail(
        escapeFence(file.content),
        remaining - overhead,
      );
      const block = `${heading}${content}${footer}`;
      fileSections.push(block);
      remaining -= block.length + 2;
    }
    if (fileSections.length > 0) {
      sections.push(`## Recent files\n\n${fileSections.join("\n\n")}`);
    }
  }

  const header = [
    MECHANICAL_SUMMARY_MARKER,
    "# Conversation Summary (Mechanical)",
    "This summary was built without a model call. It keeps user requests, tool activity, and recent file contents.",
  ];
  return [...header, ...sections].join("\n\n").trim();
}

function summarizeToolArgs(
  name: string,
  args: Record<string, unknown> | undefined,
): string {
  if (!args) {
    return "";
  }
  if (name === BuiltInToolNames.RunTerminalCommand) {
    return truncateLine(firstString(args.command) ?? "", MAX_TOOL_ARGS_CHARS);
  }
  const path = firstString(
    args.filepath,
    args.path,
    args.file_path,
    args.uri,
    args.directory,
  );
  const query = firstString(args.query, args.pattern, args.command);
  if (path && query) {
    return truncateLine(`${query} ${path}`, MAX_TOOL_ARGS_CHARS);
  }
  if (path) {
    return truncateLine(path, MAX_TOOL_ARGS_CHARS);
  }
  if (query) {
    return truncateLine(query, MAX_TOOL_ARGS_CHARS);
  }
  const parts: string[] = [];
  for (const [key, value] of Object.entries(args)) {
    if (
      /content|changes|old_string|new_string|edits|replace/i.test(key) ||
      parts.length >= 2
    ) {
      continue;
    }
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      parts.push(`${key}=${String(value)}`);
    }
  }
  return truncateLine(parts.join(", "), MAX_TOOL_ARGS_CHARS);
}

function toolResultText(state: { output?: { content?: string }[] }): string {
  return (state.output ?? [])
    .map((output) => output?.content ?? "")
    .filter((content) => !!content.trim())
    .join("\n");
}

function summarizeToolResult(
  name: string,
  status: string,
  output: string,
): string {
  if (status === "canceled") {
    return "canceled";
  }
  if (status !== "done") {
    return truncateLine(output || status, MAX_TOOL_RESULT_CHARS);
  }
  if (
    name === BuiltInToolNames.ReadFile ||
    name === BuiltInToolNames.ReadFileRange ||
    name === BuiltInToolNames.ReadCurrentlyOpenFile
  ) {
    const lines = output.split(/\r?\n/).filter((line) => line.trim()).length;
    return `read ${lines} lines, ${output.length} chars`;
  }
  if (!output.trim()) {
    return "done";
  }
  return truncateLine(output, MAX_TOOL_RESULT_CHARS);
}

/**
 * Builds a deterministic summary from history without calling a model.
 *
 * It keeps user messages under a separate budget, records concise tool
 * activity and file changes, and carries the latest read contents for files
 * that were not edited after the read. A previous mechanical summary is
 * parsed and merged so repeated compactions do not lose its entries. A
 * previous model summary is carried forward as a section.
 */
export function buildMechanicalSummary(
  history: ChatHistoryItem[],
  options: MechanicalCompactionOptions = {},
): string {
  const contextLength =
    typeof options.contextLength === "number" &&
    Number.isFinite(options.contextLength) &&
    options.contextLength > 0
      ? options.contextLength
      : DEFAULT_MECHANICAL_CONTEXT_TOKENS;
  const userPercent = clampPercent(
    options.userBudgetPercent,
    DEFAULT_MECHANICAL_USER_BUDGET_PERCENT,
    1,
    50,
  );
  const summaryPercent = clampPercent(
    options.summaryBudgetPercent,
    DEFAULT_MECHANICAL_SUMMARY_BUDGET_PERCENT,
    1,
    50,
  );
  const workingSetPercent = clampPercent(
    options.workingSetBudgetPercent,
    DEFAULT_MECHANICAL_WORKING_SET_PERCENT,
    0,
    60,
  );
  const keepRecentFiles = options.keepRecentFiles !== false;

  let parsed = emptyParsedSummary();
  let activeStart = 0;

  for (let i = history.length - 1; i >= 0; i--) {
    const previousSummary = history[i]?.conversationSummary;
    if (previousSummary) {
      parsed = parseMechanicalSummary(previousSummary);
      activeStart = findConversationSummaryCutoff(history, i) + 1;
      break;
    }
  }

  const newUserEntries: string[] = [];
  const newFileOps: string[] = [];
  const newToolEntries: string[] = [];
  const newAssistantEntries: string[] = [];
  const recentFileMap = new Map<string, string>();
  for (const file of parsed.recentFiles) {
    recentFileMap.set(file.path, file.content);
  }

  const toolMessageById = new Map<string, string>();
  for (const item of history.slice(activeStart)) {
    if (item.message.role === "tool" && item.message.toolCallId) {
      toolMessageById.set(
        item.message.toolCallId,
        renderChatMessage(item.message).trim(),
      );
    }
  }

  const processToolCall = (
    name: string,
    rawArgs: unknown,
    parsedArgs: unknown,
    status: string,
    output: string,
  ) => {
    const args =
      (parsedArgs && typeof parsedArgs === "object"
        ? (parsedArgs as Record<string, unknown>)
        : undefined) ?? safeParseJson(rawArgs);
    const path = firstString(
      args?.filepath,
      args?.path,
      args?.file_path,
      args?.uri,
    );
    const isRead = READ_TOOL_NAMES.has(name);
    const isEdit = EDIT_TOOL_NAMES.has(name);
    const isCreate = name === BuiltInToolNames.CreateNewFile;

    if (path && isEdit && status === "done") {
      recentFileMap.delete(path);
    }

    if (path && (isRead || isEdit)) {
      if (status === "done") {
        if (isRead) {
          newFileOps.push(`read: ${path}`);
          if (output.trim()) {
            recentFileMap.delete(path);
            recentFileMap.set(path, output);
          }
        } else {
          newFileOps.push(`${isCreate ? "created" : "edited"}: ${path}`);
        }
      } else if (status !== "canceled") {
        newFileOps.push(`${isRead ? "read" : "edit"} failed: ${path}`);
      }
    }

    const argsText = summarizeToolArgs(name, args);
    const resultText = summarizeToolResult(name, status, output);
    newToolEntries.push(
      `${name}(${argsText}) -> ${status}${resultText ? `: ${resultText}` : ""}`,
    );
  };

  for (const item of history.slice(activeStart)) {
    const message = item.message;
    if (message.role === "user") {
      const text = renderChatMessage(message).trim();
      if (text) {
        newUserEntries.push(text);
      }
    } else if (message.role === "assistant") {
      const content = renderChatMessage(message).trim();
      if (content) {
        newAssistantEntries.push(content);
      }
      if (item.toolCallStates?.length) {
        for (const state of item.toolCallStates) {
          const output =
            toolResultText(state) ||
            toolMessageById.get(state.toolCallId) ||
            "";
          processToolCall(
            state.toolCall?.function?.name ?? "tool",
            state.toolCall?.function?.arguments,
            state.parsedArgs ?? state.processedArgs,
            state.status,
            output,
          );
        }
      } else if (message.toolCalls?.length) {
        for (const toolCall of message.toolCalls) {
          processToolCall(
            toolCall.function?.name ?? "tool",
            toolCall.function?.arguments,
            undefined,
            "called",
            "",
          );
        }
      }
    }
  }

  const newUsersNewestFirst = [...newUserEntries].reverse();
  if (!parsed.firstUser && newUsersNewestFirst.length > 0) {
    parsed.firstUser = newUsersNewestFirst.pop();
  }
  // Newest entries first; the oldest entries come from the previous summary.
  const normalizedFirstUser = parsed.firstUser
    ? truncateLine(parsed.firstUser, MAX_ENTRY_CHARS)
    : undefined;
  parsed.userEntries = uniqueEntries([
    ...newUsersNewestFirst,
    ...parsed.userEntries,
  ]).filter((entry) => entry !== normalizedFirstUser);

  parsed.fileOps = uniqueEntries([
    ...[...newFileOps].reverse(),
    ...parsed.fileOps,
  ]);
  parsed.toolEntries = uniqueEntries([
    ...[...newToolEntries].reverse(),
    ...parsed.toolEntries,
  ]);
  parsed.assistantEntries = uniqueEntries([
    ...[...newAssistantEntries].reverse(),
    ...parsed.assistantEntries,
  ]);

  parsed.recentFiles = [...recentFileMap.entries()]
    .reverse()
    .map(([path, content]) => ({ path, content }));

  return renderMechanicalSummary(parsed, {
    userBudgetChars: resolveBudgetChars(contextLength, userPercent),
    summaryBudgetChars: resolveBudgetChars(contextLength, summaryPercent),
    workingSetBudgetChars: resolveBudgetChars(contextLength, workingSetPercent),
    keepRecentFiles,
  });
}

/**
 * Maps a flat list of chat messages (without tool call states) to history
 * items for the mechanical summary builder.
 */
export function chatMessagesToHistory(
  messages: ChatMessage[],
): ChatHistoryItem[] {
  return messages.map((message) => ({ message, contextItems: [] }));
}
