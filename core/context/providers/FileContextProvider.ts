import { BaseContextProvider } from "../";
import {
  ContextItem,
  ContextProviderDescription,
  ContextProviderExtras,
  ContextSubmenuItem,
  LoadSubmenuItemsArgs,
} from "../../";
import {
  fileContextIgnoreFileAndDir,
  isSecurityConcern,
} from "../../indexing/ignore";
import { walkDirs } from "../../indexing/walkDir";
import {
  getShortestUniqueRelativeUriPaths,
  getUriDescription,
  getUriPathBasename,
} from "../../util/uri";

const MAX_SUBMENU_ITEMS = 10_000;

class FileContextProvider extends BaseContextProvider {
  static description: ContextProviderDescription = {
    title: "file",
    displayTitle: "Files",
    description: "Type to search",
    type: "submenu",
  };

  async getContextItems(
    query: string,
    extras: ContextProviderExtras,
  ): Promise<ContextItem[]> {
    // Assume the query is a filepath
    const fileUri = query.trim();
    const content = await extras.ide.readFile(fileUri);

    const { relativePathOrBasename, last2Parts, baseName } = getUriDescription(
      fileUri,
      await extras.ide.getWorkspaceDirs(),
    );

    return [
      {
        name: baseName,
        description: last2Parts,
        content: `\`\`\`${relativePathOrBasename}\n${content}\n\`\`\``,
        uri: {
          type: "file",
          value: fileUri,
        },
      },
    ];
  }

  async loadSubmenuItems(
    args: LoadSubmenuItemsArgs,
  ): Promise<ContextSubmenuItem[]> {
    const workspaceDirs = await args.ide.getWorkspaceDirs();
    const results = await walkDirs(
      args.ide,
      {
        source: "load submenu items - file",
        overrideDefaultIgnores: fileContextIgnoreFileAndDir,
      },
      workspaceDirs,
    );
    const files = results.flat().slice(-MAX_SUBMENU_ITEMS);

    const withUniquePaths = getShortestUniqueRelativeUriPaths(
      files,
      workspaceDirs,
    );

    return withUniquePaths.map(({ uri, uniquePath }) => {
      const { relativePathOrBasename } = getUriDescription(uri, workspaceDirs);
      const relativePath = relativePathOrBasename.replace(/\\/g, "/");
      const normalizedUniquePath = uniquePath.replace(/\\/g, "/");
      const uniqueDirSlash = normalizedUniquePath.lastIndexOf("/");
      const relativeDirSlash = relativePath.lastIndexOf("/");
      // Keep the shortest unique parent directory so duplicate basenames stay
      // distinguishable, but never repeat the basename (shown as the title).
      const description =
        (uniqueDirSlash === -1
          ? ""
          : normalizedUniquePath.slice(0, uniqueDirSlash)) ||
        (relativeDirSlash === -1
          ? ""
          : relativePath.slice(0, relativeDirSlash));
      return {
        id: uri,
        title: getUriPathBasename(uri),
        description,
        metadata: { relativePath },
      };
    });
  }
}

export default FileContextProvider;
