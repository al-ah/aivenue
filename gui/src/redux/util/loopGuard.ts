import { ChatHistoryItem } from "core";

// A long periodic suffix means the model is stuck repeating itself.
export const STREAM_REPEAT_MIN_TOTAL_CHARS = 400;
export const STREAM_REPEAT_MIN_REPEATS = 12;
export const STREAM_REPEAT_MAX_PERIOD = 200;
export const STREAM_REPEAT_WINDOW_CHARS = 6000;
export const STREAM_REPEAT_CHECK_INTERVAL = 24;
export const STREAM_REPEAT_FUZZY_CHECK_INTERVAL = 160;

// Models can loop while rewording small parts of a repeated paragraph, so an
// exact periodic match is not enough. Catch repeated sentences and phrases too.
const STREAM_REPEAT_MIN_SENTENCE_CHARS = 40;
const STREAM_REPEAT_MIN_SENTENCE_REPEATS = 4;
const STREAM_REPEAT_MIN_SENTENCE_TOTAL_CHARS = 400;
const STREAM_REPEAT_NGRAM_WORDS = 8;
const STREAM_REPEAT_MIN_NGRAM_REPEATS = 6;
const STREAM_REPEAT_MIN_REPEATED_NGRAMS = 4;
const STREAM_REPEAT_SINGLE_NGRAM_REPEATS = 10;
const STREAM_REPEAT_MIN_SENTENCE_REPEATS_FOR_SHORT = 6;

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
    if (/[\p{L}\p{N}]/u.test(char)) {
      hasLetterOrDigit = true;
    }
    if (hasDistinctChar && hasLetterOrDigit) {
      return true;
    }
  }
  return false;
}

function normalizeForComparison(text: string): string {
  return text.toLowerCase().replace(/\s+/gu, " ").trim();
}

function hasRepeatedSentences(tail: string): boolean {
  const counts = new Map<string, { count: number; length: number }>();
  const segments = tail.match(/[^.!?؟۔\n]+[.!?؟۔]?/gu) ?? [];

  const addSegment = (raw: string) => {
    const normalized = normalizeForComparison(raw);
    if (
      normalized.length < STREAM_REPEAT_MIN_SENTENCE_CHARS ||
      !isMeaningfulPattern(normalized, 0, normalized.length)
    ) {
      return;
    }
    const current = counts.get(normalized);
    if (current) {
      current.count += 1;
    } else {
      counts.set(normalized, { count: 1, length: normalized.length });
    }
  };

  for (const line of tail.split(/\n+/u)) {
    addSegment(line);
  }
  for (const segment of segments) {
    addSegment(segment);
  }

  for (const { count, length } of counts.values()) {
    if (count >= STREAM_REPEAT_MIN_SENTENCE_REPEATS_FOR_SHORT) {
      return true;
    }
    if (
      count >= STREAM_REPEAT_MIN_SENTENCE_REPEATS &&
      count * length >= STREAM_REPEAT_MIN_SENTENCE_TOTAL_CHARS
    ) {
      return true;
    }
  }
  return false;
}

function hasRepeatedWordNGrams(tail: string): boolean {
  const words = tail.toLowerCase().match(/[\p{L}\p{N}_]+/gu);
  if (!words || words.length < STREAM_REPEAT_NGRAM_WORDS * 2) {
    return false;
  }

  const counts = new Map<string, number>();
  for (let i = 0; i <= words.length - STREAM_REPEAT_NGRAM_WORDS; i++) {
    const phrase = words.slice(i, i + STREAM_REPEAT_NGRAM_WORDS).join(" ");
    if (phrase.length < 40) {
      continue;
    }
    counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
  }

  let maxCount = 0;
  let repeatedNgrams = 0;
  for (const count of counts.values()) {
    if (count < STREAM_REPEAT_MIN_NGRAM_REPEATS) {
      continue;
    }
    repeatedNgrams += 1;
    if (count > maxCount) {
      maxCount = count;
    }
  }

  return (
    maxCount >= STREAM_REPEAT_SINGLE_NGRAM_REPEATS ||
    (repeatedNgrams >= STREAM_REPEAT_MIN_REPEATED_NGRAMS &&
      maxCount >= STREAM_REPEAT_MIN_NGRAM_REPEATS)
  );
}

function getRepeatWindow(text: string): string {
  return text.length > STREAM_REPEAT_WINDOW_CHARS
    ? text.slice(-STREAM_REPEAT_WINDOW_CHARS)
    : text;
}

function hasExactPeriodicSuffix(tail: string): boolean {
  const end = tail.length;
  if (end < STREAM_REPEAT_MIN_TOTAL_CHARS) {
    return false;
  }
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

function hasFuzzyRepetition(tail: string): boolean {
  if (tail.length < STREAM_REPEAT_MIN_TOTAL_CHARS) {
    return false;
  }
  return hasRepeatedSentences(tail) || hasRepeatedWordNGrams(tail);
}

export function isRepetitiveText(text: string): boolean {
  if (text.length < STREAM_REPEAT_MIN_TOTAL_CHARS) {
    return false;
  }
  const tail = getRepeatWindow(text);
  return hasExactPeriodicSuffix(tail) || hasFuzzyRepetition(tail);
}

/** Keeps only the recent streamed text and warns when it becomes periodic. */
export class StreamLoopGuard {
  private tail = "";
  private charsSinceCheck = 0;
  private charsSinceFuzzyCheck = 0;

  push(text: string): boolean {
    if (!text) {
      return false;
    }
    this.tail += text;
    this.charsSinceCheck += text.length;
    this.charsSinceFuzzyCheck += text.length;
    if (this.tail.length > STREAM_REPEAT_WINDOW_CHARS * 2) {
      this.tail = this.tail.slice(-STREAM_REPEAT_WINDOW_CHARS * 2);
    }
    if (this.tail.length < STREAM_REPEAT_MIN_TOTAL_CHARS) {
      return false;
    }

    let detected = false;
    if (this.charsSinceCheck >= STREAM_REPEAT_CHECK_INTERVAL) {
      this.charsSinceCheck = 0;
      detected = hasExactPeriodicSuffix(getRepeatWindow(this.tail));
    }
    if (
      !detected &&
      this.charsSinceFuzzyCheck >= STREAM_REPEAT_FUZZY_CHECK_INTERVAL
    ) {
      this.charsSinceFuzzyCheck = 0;
      detected = hasFuzzyRepetition(getRepeatWindow(this.tail));
    }
    return detected;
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
      // Compare the arguments the model sent, not preprocessed args that may
      // drop parameters such as the read_file chunk offset.
      const args =
        state?.parsedArgs ?? parseArguments(toolCall.function?.arguments);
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
