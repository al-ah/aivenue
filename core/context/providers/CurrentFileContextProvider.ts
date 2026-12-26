import { BaseContextProvider } from "../";
import {
  ContextItem,
  ContextProviderDescription,
  ContextProviderExtras,
} from "../../";
import { getUriDescription } from "../../util/uri";
import {
  DEFAULT_READ_FILE_CHUNK_LINES,
  limitContextFileContent,
} from "../../tools/implementations/readFileLimit";

class CurrentFileContextProvider extends BaseContextProvider {
  static description: ContextProviderDescription = {
    title: "currentFile",
    displayTitle: "Current File",
    description: "Reference the currently open file",
    type: "normal",
    renderInlineAs: "",
  };

  async getContextItems(
    query: string,
    extras: ContextProviderExtras,
  ): Promise<ContextItem[]> {
    const currentFile = await extras.ide.getCurrentFile();
    if (!currentFile) {
      return [];
    }

    const { relativePathOrBasename, last2Parts, baseName } = getUriDescription(
      currentFile.path,
      await extras.ide.getWorkspaceDirs(),
    );

    const ui = extras.config.ui;
    const { content, note } = await limitContextFileContent(
      relativePathOrBasename,
      currentFile.contents,
      extras.config.selectedModelByRole.chat ?? extras.llm,
      {
        chunked: ui?.readFileChunked !== false,
        chunkLines: ui?.readFileChunkLines ?? DEFAULT_READ_FILE_CHUNK_LINES,
        contextLimit: ui?.readFileContextLimit !== false,
      },
    );

    let prefix = "This is the currently open file:";
    let name = baseName;

    // This allows frontend to retrieve when using alt + enter or default context with slightly different copy
    if (query === "non-mention-usage") {
      prefix =
        "The following file is currently open. Don't reference it if it's not relevant to the user's message:";
      name = "Active file: " + baseName;
    }

    return [
      {
        description: last2Parts,
        content: `${prefix}\n\n\`\`\`${relativePathOrBasename}\n${content}\n\`\`\`${note ? `\n\n${note}` : ""}`,
        name,
        uri: {
          type: "file",
          value: currentFile.path,
        },
      },
    ];
  }
}

export default CurrentFileContextProvider;
