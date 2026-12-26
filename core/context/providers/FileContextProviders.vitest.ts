import { describe, expect, it, vi } from "vitest";

vi.mock("../../llm/countTokens", () => ({
  countTokensAsync: async (text: string) => Math.ceil(text.length / 4),
}));

import { ContextProviderExtras } from "../../";
import CurrentFileContextProvider from "./CurrentFileContextProvider";
import FileContextProvider from "./FileContextProvider";

const bigFile = Array.from({ length: 300 }, (_, i) => `line ${i + 1}`).join(
  "\n",
);

function makeExtras(
  chunkLines: number,
  ide: Record<string, unknown>,
): ContextProviderExtras {
  return {
    config: {
      ui: {
        readFileChunked: true,
        readFileChunkLines: chunkLines,
        readFileContextLimit: false,
      },
      selectedModelByRole: { chat: null },
    },
    ide,
    llm: null,
  } as unknown as ContextProviderExtras;
}

describe("file context chunk limit", () => {
  it("limits a file added with @ to readFileChunkLines", async () => {
    const provider = new FileContextProvider({});
    const extras = makeExtras(50, {
      readFile: async () => bigFile,
      getWorkspaceDirs: async () => ["file:///workspace"],
    });

    const [item] = await provider.getContextItems(
      "file:///workspace/big.md",
      extras,
    );

    expect(item.content).toContain("line 1\n");
    expect(item.content).toContain("line 50\n");
    expect(item.content).not.toContain("line 51\n");
    expect(item.content).toContain("showing lines 1-50 of 300");
    expect(item.content).toContain(
      "```\n\n[read_file: showing lines 1-50 of 300",
    );
  });

  it("sends a small file unchanged", async () => {
    const provider = new FileContextProvider({});
    const extras = makeExtras(50, {
      readFile: async () => "line 1\nline 2",
      getWorkspaceDirs: async () => ["file:///workspace"],
    });

    const [item] = await provider.getContextItems(
      "file:///workspace/small.md",
      extras,
    );

    expect(item.content).toBe("```small.md\nline 1\nline 2\n```");
  });

  it("limits the automatically added current file too", async () => {
    const provider = new CurrentFileContextProvider({});
    const extras = makeExtras(20, {
      getCurrentFile: async () => ({
        path: "file:///workspace/big.md",
        contents: bigFile,
      }),
      getWorkspaceDirs: async () => ["file:///workspace"],
    });

    const [item] = await provider.getContextItems("non-mention-usage", extras);

    expect(item.content).toContain("line 20\n");
    expect(item.content).not.toContain("line 21\n");
    expect(item.content).toContain("showing lines 1-20 of 300");
  });
});
