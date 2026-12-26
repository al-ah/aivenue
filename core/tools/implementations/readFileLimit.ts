import { ILLM } from "../..";
import { BuiltInToolNames } from "../builtIn";
import { countTokensAsync } from "../../llm/countTokens";
import { AivenueError, AivenueErrorReason } from "../../util/errors";

export const DEFAULT_READ_FILE_CHUNK_LINES = 200;

export interface ReadFileContentOptions {
  /** Read the file in chunks instead of returning the whole file. */
  chunked?: boolean;
  /** Maximum lines per read when chunked. Defaults to 200. */
  chunkLines?: number;
  /** Fit the result in half the model context. Defaults to true. */
  contextLimit?: boolean;
  /** First line to read, from 1. */
  offset?: number;
  /** Requested maximum number of lines. */
  limit?: number;
}

function limitExplanation(model: ILLM) {
  return (
    `Files may use half of the model's context window (contextLength ${model.contextLength}). ` +
    `If the model supports a larger context, set contextLength for it in config.`
  );
}

export async function throwIfFileExceedsHalfOfContext(
  filepath: string,
  content: string,
  model: ILLM | null,
) {
  if (model) {
    const tokens = await countTokensAsync(content, model.title);
    const tokenLimit = model.contextLength / 2;
    if (tokens > tokenLimit) {
      throw new AivenueError(
        AivenueErrorReason.FileTooLarge,
        `File ${filepath} is too large (${tokens} tokens vs ${tokenLimit} token limit). ` +
          `${limitExplanation(model)} Read a smaller range of lines instead.`,
      );
    }
  }
}

/**
 * Returns the file content, or as many whole lines from its start as fit in
 * half of the model's context, with a note saying how to read the rest.
 */
export async function fitFileToHalfOfContext(
  filepath: string,
  content: string,
  model: ILLM | null,
): Promise<string> {
  if (!model) {
    return content;
  }
  const tokenLimit = model.contextLength / 2;
  const tokens = await countTokensAsync(content, model.title);
  if (tokens <= tokenLimit) {
    return content;
  }

  const lines = content.split("\n");
  // Leave room for the note
  const budget = tokenLimit - 200;
  let fits = 0;
  let low = 1;
  let high = lines.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const count = await countTokensAsync(
      lines.slice(0, mid).join("\n"),
      model.title,
    );
    if (count <= budget) {
      fits = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  if (fits === 0) {
    throw new AivenueError(
      AivenueErrorReason.FileTooLarge,
      `File ${filepath} is too large (${tokens} tokens vs ${tokenLimit} token limit), and its first line alone doesn't fit. ` +
        limitExplanation(model),
    );
  }

  return (
    lines.slice(0, fits).join("\n") +
    `\n\n[Truncated: showing lines 1-${fits} of ${lines.length}. The whole file is ${tokens} tokens. ` +
    `${limitExplanation(model)} Use ${BuiltInToolNames.ReadFileRange} to read lines ${fits + 1} onwards.]`
  );
}

/**
 * Returns the file content for read_file. It keeps the half-context limit and
 * can also return one line chunk at a time, with the next offset for the
 * model to continue. A file is returned unchanged when it fits in one window
 * and the context limit lets all of it through.
 */
export async function limitReadFileContent(
  filepath: string,
  content: string,
  model: ILLM | null,
  options: ReadFileContentOptions = {},
): Promise<string> {
  const chunked = options.chunked === true;
  const hasWindow = options.offset !== undefined || options.limit !== undefined;
  const contextLimit = options.contextLimit !== false;

  // Keep the original behavior when neither chunk mode nor a line range is used.
  if (!chunked && !hasWindow) {
    return contextLimit
      ? fitFileToHalfOfContext(filepath, content, model)
      : content;
  }

  const lines = content.split("\n");
  if (lines.length > 1 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  const totalLines = lines.length;
  if (totalLines === 0) {
    return content;
  }

  const chunkLines = Math.max(
    1,
    Math.floor(options.chunkLines ?? DEFAULT_READ_FILE_CHUNK_LINES),
  );
  const start = Math.max(1, Math.floor(options.offset ?? 1));
  const requestedLimit =
    options.limit !== undefined && options.limit > 0
      ? Math.floor(options.limit)
      : undefined;
  const maxLines = chunked
    ? Math.min(requestedLimit ?? chunkLines, chunkLines)
    : (requestedLimit ?? totalLines - start + 1);

  if (start > totalLines) {
    return `[read_file: ${totalLines} lines total; offset ${start} is beyond the end of the file.]`;
  }

  let end = Math.min(totalLines, start - 1 + Math.max(1, maxLines));
  let selectedLines = lines.slice(start - 1, end);
  let tokenLimited = false;

  if (contextLimit && model) {
    const tokenLimit = model.contextLength / 2;
    const budget = tokenLimit - 200;
    const tokens = await countTokensAsync(
      selectedLines.join("\n"),
      model.title,
    );
    if (tokens > budget) {
      let fits = 0;
      let low = 1;
      let high = selectedLines.length - 1;
      while (low <= high) {
        const mid = Math.floor((low + high) / 2);
        const count = await countTokensAsync(
          selectedLines.slice(0, mid).join("\n"),
          model.title,
        );
        if (count <= budget) {
          fits = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }
      if (fits === 0) {
        throw new AivenueError(
          AivenueErrorReason.FileTooLarge,
          `File ${filepath} is too large (${tokens} tokens vs ${tokenLimit} token limit), and its first line alone doesn't fit. ` +
            limitExplanation(model),
        );
      }
      selectedLines = selectedLines.slice(0, fits);
      end = start - 1 + fits;
      tokenLimited = true;
    }
  }

  const wholeFile = start === 1 && end === totalLines && !tokenLimited;
  if (wholeFile) {
    return content;
  }

  let note = `[read_file: showing lines ${start}-${end} of ${totalLines}.`;
  if (tokenLimited && model) {
    note += ` The window was shortened to stay within half of the model's context window (contextLength ${model.contextLength}).`;
  }
  if (end < totalLines) {
    note += ` Call ${BuiltInToolNames.ReadFile} again with offset=${end + 1} for the next chunk, or use ${BuiltInToolNames.ReadFileRange} for a specific range.`;
  }
  note += "]";
  return `${selectedLines.join("\n")}\n\n${note}`;
}

/**
 * Limits a file added as chat context with the same settings as read_file.
 * Returns the file body and the truncation note separately so the note can be
 * shown outside the code fence.
 */
export async function limitContextFileContent(
  filepath: string,
  content: string,
  model: ILLM | null,
  options: ReadFileContentOptions = {},
): Promise<{ content: string; note?: string }> {
  const limited = await limitReadFileContent(filepath, content, model, options);
  if (limited === content) {
    return { content: limited };
  }
  const marker = "\n\n[read_file:";
  const noteIndex = limited.lastIndexOf(marker);
  if (noteIndex === -1) {
    return { content: limited };
  }
  return {
    content: limited.slice(0, noteIndex),
    note: limited.slice(noteIndex + 2),
  };
}
