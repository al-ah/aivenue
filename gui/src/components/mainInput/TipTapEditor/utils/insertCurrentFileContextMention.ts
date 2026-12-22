import { Editor } from "@tiptap/core";
import { ContextProviderDescription } from "core";
import { getUriPathBasename } from "core/util/uri";
import { Mention } from "../extensions";

function isEditorContentEmpty(editor: Editor): boolean {
  const editorContent = editor.getJSON();

  if (!editorContent.content || editorContent.content.length === 0) {
    return true;
  }

  const firstNode = editorContent.content[0];
  if (
    firstNode.type === "paragraph" &&
    (firstNode.content || []).length === 0
  ) {
    return true;
  }

  return false;
}

/**
 * inserts the current file context as a removable mention in the editor area
 *
 * skips if there is any other content in the editor
 *
 * uses tiptap's `create` method to create a new node under the hood
 */
function createCurrentFileMention(
  contextProviders: ContextProviderDescription[],
) {
  const foundCurrentFileProvider = contextProviders.find(
    (provider) => provider.title === "currentFile",
  );

  if (!foundCurrentFileProvider) {
    return undefined;
  }

  return {
    name: foundCurrentFileProvider.displayTitle,
    description: foundCurrentFileProvider.description,
    id: foundCurrentFileProvider.title,
    label: foundCurrentFileProvider.displayTitle,
    renderInlineAs: foundCurrentFileProvider.renderInlineAs,
    type: foundCurrentFileProvider.type,
    itemType: "contextProvider",
  };
}

export function editorHasCurrentFileMention(editor: Editor): boolean {
  let found = false;
  editor.state.doc.descendants((node) => {
    if (
      node.type.name === Mention.name &&
      node.attrs.id === "currentFile" &&
      node.attrs.itemType === "contextProvider"
    ) {
      found = true;
      return false;
    }
    return !found;
  });
  return found;
}

export function insertCurrentFileContextMention(
  editor: Editor,
  contextProviders: ContextProviderDescription[],
) {
  if (!isEditorContentEmpty(editor)) {
    return;
  }

  const attrs = createCurrentFileMention(contextProviders);
  if (attrs) {
    const node = editor.schema.nodes[Mention.name].create(attrs);

    editor
      .chain()
      .insertContent([node.toJSON(), { type: "text", text: " " }]) // add a space after the mention
      .run();
  }
}

function editorHasFileMention(editor: Editor, filePath: string): boolean {
  let found = false;
  editor.state.doc.descendants((node) => {
    if (
      node.type.name === Mention.name &&
      node.attrs.itemType === "file" &&
      (node.attrs.query === filePath || node.attrs.id === filePath)
    ) {
      found = true;
      return false;
    }
    return !found;
  });
  return found;
}

/**
 * Adds a file mention for the given file at the end of the editor, even when
 * the editor already has content. Multiple different files can be added.
 * Does nothing if the same file is already mentioned.
 */
export function appendFileContextMention(
  editor: Editor,
  filePath: string,
): boolean {
  if (editorHasFileMention(editor, filePath)) {
    return false;
  }

  const node = editor.schema.nodes[Mention.name].create({
    id: filePath,
    query: filePath,
    label: getUriPathBasename(filePath),
    itemType: "file",
  });
  editor
    .chain()
    .focus("end")
    .insertContent([node.toJSON(), { type: "text", text: " " }])
    .run();
  return true;
}
