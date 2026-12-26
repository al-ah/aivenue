import { resolveInputPath } from "../../util/pathResolver";
import { getUriPathBasename } from "../../util/uri";

import { ToolImpl } from ".";
import { throwIfFileIsSecurityConcern } from "../../indexing/ignore";
import { getOptionalNumberArg, getStringArg } from "../parseArgs";
import {
  DEFAULT_READ_FILE_CHUNK_LINES,
  limitReadFileContent,
} from "./readFileLimit";
import { AivenueError, AivenueErrorReason } from "../../util/errors";

export const readFileImpl: ToolImpl = async (args, extras) => {
  const filepath = getStringArg(args, "filepath");

  // Resolve the path first to get the actual path for security check
  const resolvedPath = await resolveInputPath(extras.ide, filepath);
  if (!resolvedPath) {
    throw new AivenueError(
      AivenueErrorReason.FileNotFound,
      `File "${filepath}" does not exist or is not accessible. You might want to check the path and try again.`,
    );
  }

  // Security check on the resolved display path
  throwIfFileIsSecurityConcern(resolvedPath.displayPath);

  const offset = getOptionalNumberArg(args, "offset");
  const limit = getOptionalNumberArg(args, "limit");
  const ui = extras.config.ui;
  const content = await limitReadFileContent(
    resolvedPath.displayPath,
    await extras.ide.readFile(resolvedPath.uri),
    extras.config.selectedModelByRole.chat,
    {
      chunked: ui?.readFileChunked !== false,
      chunkLines: ui?.readFileChunkLines ?? DEFAULT_READ_FILE_CHUNK_LINES,
      contextLimit: ui?.readFileContextLimit !== false,
      offset: offset !== undefined && offset > 0 ? offset : undefined,
      limit: limit !== undefined && limit > 0 ? limit : undefined,
    },
  );

  return [
    {
      name: getUriPathBasename(resolvedPath.uri),
      description: resolvedPath.displayPath,
      content,
      uri: {
        type: "file",
        value: resolvedPath.uri,
      },
    },
  ];
};
