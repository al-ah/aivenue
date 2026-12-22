import { PlusIcon } from "@heroicons/react/24/outline";
import type { Editor } from "@tiptap/core";
import { modelSupportsImages } from "core/llm/autodetect";
import { getUriPathBasename } from "core/util/uri";
import { useCallback, useContext, useEffect, useState } from "react";
import { IdeMessengerContext } from "../../../../context/IdeMessenger";
import { useWebviewListener } from "../../../../hooks/useWebviewListener";
import { useAppSelector } from "../../../../redux/hooks";
import { selectSelectedChatModel } from "../../../../redux/slices/configSlice";
import FileIcon from "../../../FileIcon";
import { appendFileContextMention } from "../utils/insertCurrentFileContextMention";
import {
  getImageMimeTypeForPath,
  handleImageFileFromPath,
} from "../utils/imageUtils";

interface CurrentFileChipProps {
  editor: Editor | null;
  isStreaming: boolean;
}

export function CurrentFileChip({ editor, isStreaming }: CurrentFileChipProps) {
  const ideMessenger = useContext(IdeMessengerContext);
  const defaultModel = useAppSelector(selectSelectedChatModel);
  const [filePath, setFilePath] = useState<string | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      const current = await ideMessenger.ide.getCurrentFile();
      setFilePath(
        current?.path && !current.isUntitled ? current.path : undefined,
      );
    } catch {
      setFilePath(undefined);
    }
  }, [ideMessenger]);

  useEffect(() => {
    void refresh();

    const onFocus = () => void refresh();
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refresh]);

  useWebviewListener(
    "focusAivenueInput",
    async () => {
      await refresh();
    },
    [refresh],
  );
  useWebviewListener(
    "focusAivenueInputWithoutClear",
    async () => {
      await refresh();
    },
    [refresh],
  );
  useWebviewListener(
    "focusAivenueInputWithNewSession",
    async () => {
      await refresh();
    },
    [refresh],
  );
  useWebviewListener(
    "newSession",
    async () => {
      await refresh();
    },
    [refresh],
  );
  useWebviewListener(
    "didChangeActiveTextEditor",
    async () => {
      await refresh();
    },
    [refresh],
  );

  if (!filePath || !editor) {
    return null;
  }

  const fileName = getUriPathBasename(filePath);
  const isImage = !!getImageMimeTypeForPath(filePath);

  const onClick = () => {
    if (!editor || isStreaming) {
      return;
    }

    if (isImage) {
      const supportsImages =
        !!defaultModel &&
        modelSupportsImages(
          defaultModel.provider,
          defaultModel.model,
          defaultModel.title,
          defaultModel.capabilities,
        );
      if (!supportsImages) {
        void ideMessenger.ide.showToast(
          "warning",
          "This model does not support images.",
        );
        return;
      }
      const path = filePath;
      void handleImageFileFromPath(ideMessenger, path).then((result) => {
        if (!result || editor.isDestroyed) {
          return;
        }
        const [_, dataUrl] = result;
        const node = editor.state.schema.nodes.image.create({ src: dataUrl });
        editor.commands.command(({ tr }) => {
          tr.insert(0, node);
          return true;
        });
      });
      return;
    }

    appendFileContextMention(editor, filePath);
  };

  return (
    <div className="mb-1 flex items-center">
      <button
        type="button"
        data-testid="current-file-chip"
        title="Add the current file to the chat"
        disabled={isStreaming}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        className="inline-flex max-w-full items-center gap-1 rounded-md border border-[#ffffff22] bg-[#ffffff0d] px-1.5 py-0.5 text-xs opacity-80 transition-opacity hover:opacity-100 disabled:cursor-default disabled:opacity-40"
      >
        <PlusIcon className="h-3 w-3 flex-shrink-0" />
        <FileIcon filename={fileName} height="14px" width="14px" />
        <span className="truncate">{fileName}</span>
      </button>
    </div>
  );
}
