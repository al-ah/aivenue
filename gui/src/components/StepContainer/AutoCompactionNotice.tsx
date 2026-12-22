import { XMarkIcon } from "@heroicons/react/24/outline";
import { ChatHistoryItem } from "core";
import { useState } from "react";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import { setAutoCompactionNotice } from "../../redux/slices/sessionSlice";
import StyledMarkdownPreview from "../StyledMarkdownPreview";

function findLatestSummary(history: ChatHistoryItem[]) {
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].conversationSummary) {
      return { index: i, summary: history[i].conversationSummary! };
    }
  }
  return undefined;
}

/**
 * Shown after the conversation was compacted automatically, because the
 * compaction point itself can be far above the current scroll position.
 */
export default function AutoCompactionNotice() {
  const dispatch = useAppDispatch();
  const notice = useAppSelector((state) => state.session.autoCompactionNotice);
  const history = useAppSelector((state) => state.session.history);
  const [open, setOpen] = useState(false);

  if (!notice) {
    return null;
  }

  const latest = findLatestSummary(history);
  if (!latest) {
    return null;
  }

  return (
    <div className="mx-1.5 my-2">
      <div className="bg-vsc-input-background rounded-md shadow-sm">
        <div className="text-description flex items-center gap-2 px-3 py-2 text-xs">
          <span className="flex-1">
            Conversation compacted automatically. Older messages were summarized
            to save context.
          </span>
          <button
            type="button"
            className="hover:text-foreground cursor-pointer underline"
            onClick={() => setOpen(!open)}
          >
            {open ? "Hide summary" : "Show summary"}
          </button>
          <button
            type="button"
            aria-label="Dismiss"
            className="hover:text-foreground cursor-pointer"
            onClick={() => dispatch(setAutoCompactionNotice(false))}
          >
            <XMarkIcon className="h-3 w-3" />
          </button>
        </div>
        {open && (
          <>
            <div className="border-border border-0 border-t border-solid"></div>
            <div className="max-h-64 overflow-y-auto px-3 pb-3 pt-2">
              <StyledMarkdownPreview
                isRenderingInStepContainer
                source={latest.summary}
                itemIndex={latest.index}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
