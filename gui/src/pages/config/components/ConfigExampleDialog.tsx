import {
  ArrowTopRightOnSquareIcon,
  CheckIcon,
  ClipboardDocumentIcon,
} from "@heroicons/react/24/outline";
import { useContext, useState } from "react";
import { Button } from "../../../components/ui";
import { IdeMessengerContext } from "../../../context/IdeMessenger";
import exampleConfig from "../../../../../config.example.yaml?raw";

interface ConfigExampleDialogProps {
  onClose: () => void;
}

export function ConfigExampleDialog({ onClose }: ConfigExampleDialogProps) {
  const ideMessenger = useContext(IdeMessengerContext);
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(exampleConfig);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mx-auto box-border flex w-full min-w-0 max-w-lg flex-col p-5 sm:p-6">
      <div className="mb-4">
        <h1 className="m-0 text-center text-xl font-semibold">
          Example config
        </h1>
        <p className="text-description m-0 mt-1 text-center text-xs">
          Copy this into{" "}
          <code className="font-mono">~/.aivenue/config.yaml</code> and edit the
          values. Save the file and Aivenue reloads it.
        </p>
      </div>

      <pre className="bg-input border-border m-0 box-border max-h-[55vh] w-full max-w-full overflow-auto rounded-md border border-solid p-3 font-mono text-xs leading-relaxed">
        {exampleConfig}
      </pre>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="my-0"
          onClick={() => void handleCopy()}
        >
          {copied ? (
            <>
              <CheckIcon className="mr-1 inline h-3 w-3" />
              Copied
            </>
          ) : (
            <>
              <ClipboardDocumentIcon className="mr-1 inline h-3 w-3" />
              Copy YAML
            </>
          )}
        </Button>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="my-0"
            onClick={onClose}
          >
            Close
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            className="my-0"
            onClick={() => {
              ideMessenger.post("config/openProfile", { profileId: undefined });
              onClose();
            }}
          >
            Open my config file
            <ArrowTopRightOnSquareIcon className="ml-1 inline h-3 w-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}
