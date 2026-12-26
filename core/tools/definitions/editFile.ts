import { ToolPolicy } from "@aivenue/terminal-security";
import { Tool } from "../..";
import { EDIT_CODE_INSTRUCTIONS } from "../../llm/defaultSystemMessages";
import { ResolvedPath, resolveInputPath } from "../../util/pathResolver";
import { BUILT_IN_GROUP_NAME, BuiltInToolNames } from "../builtIn";
import { evaluateFileAccessPolicy } from "../policies/fileAccess";

export interface EditToolArgs {
  filepath: string;
  changes: string;
}

export const NO_PARALLEL_TOOL_CALLING_INSTRUCTION =
  "This tool CANNOT be called in parallel with any other tools, including itself";

export function evaluateEditedFilePathPolicy(
  basePolicy: ToolPolicy,
  _: Record<string, unknown>,
  processedArgs?: Record<string, unknown>,
): ToolPolicy {
  const resolvedPath = processedArgs?.resolvedPath as
    | ResolvedPath
    | null
    | undefined;
  if (!resolvedPath) return basePolicy;

  return evaluateFileAccessPolicy(basePolicy, resolvedPath.isWithinWorkspace);
}

const CHANGES_DESCRIPTION =
  "Any modifications to the file, showing only needed changes. Do NOT wrap this in a codeblock or write anything besides the code changes. In larger files, use brief language-appropriate placeholders for large unmodified sections, e.g. '// ... existing code ...'";

export const editFileTool: Tool = {
  type: "function",
  displayTitle: "Edit File",
  wouldLikeTo: "edit {{{ filepath }}}",
  isCurrently: "editing {{{ filepath }}}",
  hasAlready: "edited {{{ filepath }}}",
  group: BUILT_IN_GROUP_NAME,
  readonly: false,
  isInstant: false,
  function: {
    name: BuiltInToolNames.EditExistingFile,
    description: `Use this tool to edit an EXISTING file. It FAILS if the file does not exist. Before using it, read the file with ${BuiltInToolNames.ReadFile} or ${BuiltInToolNames.ReadCurrentlyOpenFile} so you know its current contents. If the file does not exist, use ${BuiltInToolNames.CreateNewFile} to create it instead. For a small exact text change, ${BuiltInToolNames.SingleFindAndReplace} may be better.\n${EDIT_CODE_INSTRUCTIONS}\n${NO_PARALLEL_TOOL_CALLING_INSTRUCTION}`,
    parameters: {
      type: "object",
      required: ["filepath", "changes"],
      properties: {
        filepath: {
          type: "string",
          description:
            "The path of the file to edit, relative to the root of the workspace.",
        },
        changes: {
          type: "string",
          description: CHANGES_DESCRIPTION,
        },
      },
    },
  },
  defaultToolPolicy: "allowedWithPermission",
  systemMessageDescription: {
    prefix: `To edit an EXISTING file, use the ${BuiltInToolNames.EditExistingFile} tool with
- filepath: the relative filepath to the file.
- changes: ${CHANGES_DESCRIPTION}
This tool only works on files that already exist. If the file does not exist, use ${BuiltInToolNames.CreateNewFile} instead. Only use this tool if you already know the contents of the file. Otherwise, use the ${BuiltInToolNames.ReadFile} or ${BuiltInToolNames.ReadCurrentlyOpenFile} tool to read it first.
For example:`,
    exampleArgs: [
      ["filepath", "path/to/the_file.ts"],
      [
        "changes",
        "// ... existing code ...\nfunction subtract(a: number, b: number): number {\n  return a - b;\n}\n// ... rest of code ...",
      ],
    ],
  },
  preprocessArgs: async (args, { ide }) => {
    const filepath = args.filepath;
    if (typeof filepath !== "string" || !filepath.trim()) {
      return { ...args };
    }
    let resolvedPath = await resolveInputPath(ide, filepath);
    if (!resolvedPath) {
      // editImpl can resolve a relative path through open editors.
      try {
        const openFiles = await ide.getOpenFiles();
        const normalized = filepath.replaceAll("\\", "/");
        const match = openFiles.find(
          (uri) => uri.endsWith(filepath) || uri.endsWith(normalized),
        );
        if (match) {
          resolvedPath = {
            uri: match,
            displayPath: filepath,
            isAbsolute: false,
            isWithinWorkspace: false,
          };
        }
      } catch {
        // No open file list available.
      }
    }
    return { ...args, resolvedPath };
  },
  evaluateToolCallPolicy: evaluateEditedFilePathPolicy,
};
