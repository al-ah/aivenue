import { ChatHistoryItem } from "core";

// A long periodic suffix means the model is stuck repeating itself.
export const STREAM_REPEAT_MIN_TOTAL_CHARS = 400;
export const STREAM_REPEAT_MIN_REPEATS = 12;
export const STREAM_REPEAT_MAX_PERIOD = 200;
export const STREAM_REPEAT_WINDOW_CHARS = 6000;
export const STREAM_REPEAT_CHECK_INTERVAL = 24;

// Stop before running the same tool call again and again with the same args.
export const MAX_CONSECUTIVE_IDENTICAL_TOOL_CALLS = 3;

function isMeaningfulPattern(
  text: string,
  start: number,
  end: number,
): boolean {
  const first = text[start];
  let hasDistinctChar = false;
  let hasLetterOrDigit = false;
  for (let i = start; i < end; i++) {
    const char = text[i];
    if (char !== first) {
      hasDistinctChar = true;
    }
    if (/[A-Za-z0-9]/.test(char)) {
      hasLetterOrDigit = true;
    }
    if (hasDistinctChar && hasLetterOrDigit) {
      return true;
    }
  }
  return false;
}

export function isRepetitiveText(text: string): boolean {
  if (text.length < STREAM_REPEAT_MIN_TOTAL_CHARS) {
    return false;
  }
  const tail =
    text.length > STREAM_REPEAT_WINDOW_CHARS
      ? text.slice(-STREAM_REPEAT_WINDOW_CHARS)
      : text;
  const end = tail.length;
  const maxPeriod = Math.min(
    STREAM_REPEAT_MAX_PERIOD,
    Math.floor(end / STREAM_REPEAT_MIN_REPEATS),
  );

  for (let period = 1; period <= maxPeriod; period++) {
    if (tail[end - 1] !== tail[end - 1 - period]) {
      continue;
    }
    const repeats = Math.max(
      STREAM_REPEAT_MIN_REPEATS,
      Math.ceil(STREAM_REPEAT_MIN_TOTAL_CHARS / period),
    );
    const required = period * repeats;
    if (required > end) {
      continue;
    }
    const start = end - required;
    if (!isMeaningfulPattern(tail, end - period, end)) {
      continue;
    }
    let matches = true;
    for (let i = start + period; i < end; i++) {
      if (tail[i] !== tail[i - period]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return true;
    }
  }
  return false;
}

/** Keeps only the recent streamed text and warns when it becomes periodic. */
export class StreamLoopGuard {
  private tail = "";
  private charsSinceCheck = 0;

  push(text: string): boolean {
    if (!text) {
      return false;
    }
    this.tail += text;
    this.charsSinceCheck += text.length;
    if (this.tail.length > STREAM_REPEAT_WINDOW_CHARS * 2) {
      this.tail = this.tail.slice(-STREAM_REPEAT_WINDOW_CHARS * 2);
    }
    if (
      this.tail.length < STREAM_REPEAT_MIN_TOTAL_CHARS ||
      this.charsSinceCheck < STREAM_REPEAT_CHECK_INTERVAL
    ) {
      return false;
    }
    this.charsSinceCheck = 0;
    return isRepetitiveText(this.tail);
  }
}

function normalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeValue);
  }
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = normalizeValue((value as Record<string, unknown>)[key]);
        return result;
      }, {});
  }
  return value;
}

function canonicalArgs(args: unknown): string {
  try {
    return JSON.stringify(normalizeValue(args));
  } catch {
    return String(args);
  }
}

function parseArguments(raw: unknown): unknown {
  if (typeof raw !== "string") {
    return raw ?? {};
  }
  try {
    return JSON.parse(raw);
  } catch {
    return raw.trim();
  }
}

export interface RepeatedToolCall {
  toolCallId: string;
  toolName: string;
  count: number;
}

/**
 * Returns the repeat info when the latest consecutive tool calls have the same
 * name and arguments at least `maxConsecutive` times.
 */
export function findRepeatedToolCall(
  history: ChatHistoryItem[],
  maxConsecutive: number = MAX_CONSECUTIVE_IDENTICAL_TOOL_CALLS,
): RepeatedToolCall | null {
  interface Entry {
    toolCallId: string;
    toolName: string;
    signature: string;
  }

  // Only check the current turn so an old conversation never triggers this.
  let startIndex = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i]?.message.role === "user") {
      startIndex = i + 1;
      break;
    }
  }

  const entries: Entry[] = [];
  for (const item of history.slice(startIndex)) {
    if (item.message.role !== "assistant" || !item.message.toolCalls?.length) {
      continue;
    }
    const statesById = new Map(
      (item.toolCallStates ?? []).map((state) => [state.toolCallId, state]),
    );
    for (const toolCall of item.message.toolCalls) {
      if (!toolCall.id) {
        continue;
      }
      const state = statesById.get(toolCall.id);
      if (
        state?.status === "generating" ||
        state?.status === "canceled" ||
        state?.status === "errored"
      ) {
        // Allow retries after a failed tool call; only ignore calls that are
        // still streaming or were rejected.
        continue;
      }
      const toolName = toolCall.function?.name ?? "";
      const args =
        state?.processedArgs ??
        state?.parsedArgs ??
        parseArguments(toolCall.function?.arguments);
      entries.push({
        toolCallId: toolCall.id,
        toolName,
        signature: `${toolName}::${canonicalArgs(args)}`,
      });
    }
  }

  if (entries.length < maxConsecutive) {
    return null;
  }

  const tailEntry = entries[entries.length - 1];
  if (!tailEntry) {
    return null;
  }
  let count = 1;
  for (let i = entries.length - 2; i >= 0; i--) {
    if (entries[i]?.signature !== tailEntry.signature) {
      break;
    }
    count++;
  }

  if (count < maxConsecutive) {
    return null;
  }
  return {
    toolCallId: tailEntry.toolCallId,
    toolName: tailEntry.toolName,
    count,
  };
}
