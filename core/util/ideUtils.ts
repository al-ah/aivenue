import { IDE } from "..";

import {
  joinEncodedUriPathSegmentToUri,
  joinPathsToUri,
  pathToUriPathSegment,
} from "./uri";

/*
  This function takes a relative (to workspace) filepath, or an absolute path
  or file:// URI, and checks each workspace for if it exists or not.
  Only returns fully resolved URI if it exists
*/
export async function resolveRelativePathInDir(
  rawPath: string,
  ide: IDE,
  dirUriCandidates?: string[],
): Promise<string | undefined> {
  const inputPath = rawPath.trim();

  if (inputPath.startsWith("file://")) {
    return (await ide.fileExists(inputPath)) ? inputPath : undefined;
  }

  // Models sometimes send an absolute path even when the tool asks for a
  // workspace-relative path. Appending it to the workspace makes a path such
  // as file:///workspace/C%3A/Users/... that never exists. Build the file URI
  // by hand: this module also runs in the browser (GUI), where Node's path
  // helpers are not available.
  const absoluteUri = absolutePathToFileUri(inputPath);
  if (absoluteUri) {
    return (await ide.fileExists(absoluteUri)) ? absoluteUri : undefined;
  }

  const dirs = dirUriCandidates ?? (await ide.getWorkspaceDirs());
  for (const dirUri of dirs) {
    const fullUri = joinPathsToUri(dirUri, inputPath);
    if (await ide.fileExists(fullUri)) {
      return fullUri;
    }
  }

  return undefined;
}

function encodePathSegments(pathValue: string): string {
  return pathValue
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/** Returns a file:// URI for an absolute OS path, or undefined for a relative path. */
function absolutePathToFileUri(inputPath: string): string | undefined {
  // Windows drive path: C:\folder\file or C:/folder/file
  const windowsDrive = /^([a-zA-Z]):[\\/](.*)$/.exec(inputPath);
  if (windowsDrive) {
    const drive = windowsDrive[1].toUpperCase();
    const rest = encodePathSegments(windowsDrive[2].replace(/\\/g, "/"));
    return `file:///${drive}:/${rest}`;
  }

  // Windows UNC path: \\server\share\file
  if (inputPath.startsWith("\\\\") || inputPath.startsWith("//")) {
    const rest = inputPath.slice(2).replace(/\\/g, "/");
    const slashIndex = rest.indexOf("/");
    if (slashIndex <= 0) {
      return undefined;
    }
    const host = encodeURIComponent(rest.slice(0, slashIndex));
    const pathPart = encodePathSegments(rest.slice(slashIndex + 1));
    return `file://${host}/${pathPart}`;
  }

  // POSIX absolute path: /folder/file
  if (inputPath.startsWith("/")) {
    return `file:///${encodePathSegments(inputPath)}`;
  }

  return undefined;
}

/*
  Same as above but in this case the relative path does not need to exist (e.g. file to be created, etc)
  Checks closes match with the dirs, path segment by segment
  and based on which workspace has the closest matching path, returns resolved URI
  If no meaninful path match just concatenates to first dir's uri
*/
export async function inferResolvedUriFromRelativePath(
  _relativePath: string,
  ide: IDE,
  dirCandidates?: string[],
): Promise<string> {
  const trimmedPath = _relativePath.trim();
  const absoluteUri = absolutePathToFileUri(trimmedPath);
  if (absoluteUri) {
    return absoluteUri;
  }
  const relativePath = trimmedPath.replaceAll("\\", "/");
  const dirs = dirCandidates ?? (await ide.getWorkspaceDirs());

  if (dirs.length === 0) {
    throw new Error("inferResolvedUriFromRelativePath: no dirs provided");
  }

  const segments = pathToUriPathSegment(relativePath).split("/");
  // Generate all possible suffixes from shortest to longest
  const suffixes: string[] = [];
  for (let i = segments.length - 1; i >= 0; i--) {
    suffixes.push(segments.slice(i).join("/"));
  }

  // For each suffix, try to find a unique matching dir/file
  for (const suffix of suffixes) {
    const uris = dirs.map((dir) => ({
      dir,
      partialUri: joinEncodedUriPathSegmentToUri(dir, suffix),
    }));
    const promises = uris.map(async ({ partialUri, dir }) => {
      const exists = await ide.fileExists(partialUri);
      return {
        dir,
        partialUri,
        exists,
      };
    });
    const existenceChecks = await Promise.all(promises);

    const existingUris = existenceChecks.filter(({ exists }) => exists);

    // If exactly one directory matches, use it
    if (existingUris.length === 1) {
      return joinEncodedUriPathSegmentToUri(
        existingUris[0].dir,
        segments.join("/"),
      );
    }
  }

  // Sometimes the model will decide to only output the base name or small number of path parts
  // in which case we shouldn't create a new file if it matches the current file
  const activeFile = await ide.getCurrentFile();
  if (activeFile && activeFile.path.endsWith(relativePath)) {
    return activeFile.path;
  }

  // If no unique match found, use the first directory
  return joinPathsToUri(dirs[0], relativePath);
}
