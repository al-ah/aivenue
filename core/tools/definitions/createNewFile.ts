import { ToolPolicy } from "@aivenue/terminal-security";
import { Tool } from "../..";
import { AivenueError, AivenueErrorReason } from "../../util/errors";
import { ResolvedPath, resolveInputPath } from "../../util/pathResolver";
import { BUILT_IN_GROUP_NAME, BuiltInToolNames } from "../builtIn";
import { evaluateFileAccessPolicy } from "../policies/fileAccess";

export const createNewFileTool: Tool = {
  type: "function",
  displayTitle: "Create New File",
  wouldLikeTo: "create {{{ filepath }}}",
  isCurrently: "creating {{{ filepath }}}",
  hasAlready: "created {{{ filepath }}}",
  group: BUILT_IN_GROUP_NAME,
  readonly: false,
  isInstant: true,
  function: {
    name: BuiltInToolNames.CreateNewFile,
    description: `Create a NEW file that does not exist yet. This tool FAILS if the file already exists and does not overwrite it.

IMPORTANT:
- NEVER use this tool for a file that already exists. To change an existing file, use ${BuiltInToolNames.EditExistingFile}, ${BuiltInToolNames.SingleFindAndReplace}, or ${BuiltInToolNames.MultiEdit} instead.
- If you are not sure whether the file exists, check first with ${BuiltInToolNames.ReadFile}, ${BuiltInToolNames.LSTool}, or ${BuiltInToolNames.FileGlobSearch}.
- Do not create a file with the same name to replace its contents. Read it and edit it instead so existing data is kept.`,
    parameters: {
      type: "object",
      required: ["filepath", "contents"],
      properties: {
        filepath: {
          type: "string",
          description:
            "The path where the new file should be created. Can be a relative path (from workspace root), absolute path, tilde path (~/...), or file:// URI.",
        },
        contents: {
          type: "string",
          description: "The contents to write to the new file",
        },
      },
    },
  },
  defaultToolPolicy: "allowedWithPermission",
  systemMessageDescription: {
    prefix: `To create a NEW file that does not exist yet, use the ${BuiltInToolNames.CreateNewFile} tool with the filepath and new contents. This tool FAILS if the file already exists. To change an existing file, use ${BuiltInToolNames.EditExistingFile} instead. If you are not sure the file exists, read it or list the folder first. For example, to create a file located at 'path/to/file.txt', you would respond with:`,
    exampleArgs: [
      ["filepath", "path/to/the_file.txt"],
      ["contents", "Contents of the file"],
    ],
  },
  preprocessArgs: async (args, { ide }) => {
    const filepath = args.filepath as string;
    const resolvedPath = await resolveInputPath(ide, filepath);
    if (resolvedPath && (await ide.fileExists(resolvedPath.uri))) {
      throw new AivenueError(
        AivenueErrorReason.FileAlreadyExists,
        `File ${filepath} already exists. Do NOT call ${BuiltInToolNames.CreateNewFile} for an existing file. Use ${BuiltInToolNames.EditExistingFile}, ${BuiltInToolNames.SingleFindAndReplace}, or ${BuiltInToolNames.MultiEdit} to edit it, or choose a different file name.`,
      );
    }

    // Store the resolved path info in args for policy evaluation
    return {
      resolvedPath,
    };
  },
  evaluateToolCallPolicy: (
    basePolicy: ToolPolicy,
    _: Record<string, unknown>,
    processedArgs?: Record<string, unknown>,
  ): ToolPolicy => {
    const resolvedPath = processedArgs?.resolvedPath as
      | ResolvedPath
      | null
      | undefined;
    if (!resolvedPath) return basePolicy;

    return evaluateFileAccessPolicy(basePolicy, resolvedPath.isWithinWorkspace);
  },
};
