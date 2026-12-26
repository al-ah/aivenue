import { IDE } from "../..";
import { AivenueError, AivenueErrorReason } from "../../util/errors";
import { resolveRelativePathInDir } from "../../util/ideUtils";

export async function validateSearchAndReplaceFilepath(
  filepath: unknown,
  ide: IDE,
) {
  if (!filepath || typeof filepath !== "string") {
    throw new AivenueError(
      AivenueErrorReason.FindAndReplaceMissingFilepath,
      "filepath (string) is required",
    );
  }
  const resolvedFilepath = await resolveRelativePathInDir(filepath, ide);
  if (!resolvedFilepath) {
    throw new AivenueError(
      AivenueErrorReason.FileNotFound,
      `File ${filepath} does not exist. Use create_new_file to create a new file, or check the path with read_file or ls first.`,
    );
  }
  return resolvedFilepath;
}
