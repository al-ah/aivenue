import { describe, expect, it, vi } from "vitest";
import { countTokensAsync } from "../../llm/countTokens";

// The real async tokenizer runs in a worker that isn't built for tests
vi.mock("../../llm/countTokens", () => ({
  countTokensAsync: async (text: string) => Math.ceil(text.length / 4),
}));
import {
  fitFileToHalfOfContext,
  limitReadFileContent,
  throwIfFileExceedsHalfOfContext,
} from "./readFileLimit";

const model = { title: "gpt-4o", contextLength: 2000 } as any;
const bigFile = Array.from(
  { length: 400 },
  (_, i) => `const value${i} = "line number ${i}";`,
).join("\n");

describe("fitFileToHalfOfContext", () => {
  it("returns a small file unchanged", async () => {
    expect(await fitFileToHalfOfContext("a.ts", "hello", model)).toBe("hello");
  });

  it("returns the lines that fit and says how to read the rest", async () => {
    const result = await fitFileToHalfOfContext("a.ts", bigFile, model);
    const match = /showing lines 1-(\d+) of 400/.exec(result);
    expect(match).not.toBeNull();
    const shown = Number(match![1]);
    expect(shown).toBeGreaterThan(10);
    expect(
      result.startsWith(bigFile.split("\n").slice(0, shown).join("\n")),
    ).toBe(true);
    expect(result).toContain(`read_file_range to read lines ${shown + 1}`);
    expect(result).toContain("contextLength 2000");
    expect(await countTokensAsync(result, model.title)).toBeLessThanOrEqual(
      1000,
    );
  });

  it("the range tool still refuses an oversized range, with the reason", async () => {
    await expect(
      throwIfFileExceedsHalfOfContext("a.ts", bigFile, model),
    ).rejects.toThrow(/set contextLength/);
  });
});

const manyLines = Array.from({ length: 500 }, (_, i) => `line ${i + 1}`).join(
  "\n",
);

describe("limitReadFileContent", () => {
  it("returns a small file unchanged", async () => {
    expect(
      await limitReadFileContent("a.ts", "hello\nworld", model, {
        chunked: true,
        chunkLines: 200,
        contextLimit: true,
      }),
    ).toBe("hello\nworld");
  });

  it("returns the first chunk and tells the model the next offset", async () => {
    const result = await limitReadFileContent("a.ts", manyLines, null, {
      chunked: true,
      chunkLines: 200,
    });
    expect(result).toContain("line 1");
    expect(result).toContain("line 200");
    expect(result).toContain("showing lines 1-200 of 500");
    expect(result).toContain("read_file again with offset=201");
    expect(result.split("\n\n[read_file:")[0].split("\n")).toHaveLength(200);
  });

  it("supports offset and caps the limit to the chunk size", async () => {
    const result = await limitReadFileContent("a.ts", manyLines, null, {
      chunked: true,
      chunkLines: 200,
      offset: 201,
      limit: 500,
    });
    expect(result).toContain("line 201");
    expect(result).toContain("line 400");
    expect(result).toContain("showing lines 201-400 of 500");
    expect(result).toContain("offset=401");
    expect(result.split("\n\n[read_file:")[0].split("\n")).toHaveLength(200);
  });

  it("still fits a chunk in half of the model context", async () => {
    const result = await limitReadFileContent("a.ts", bigFile, model, {
      chunked: true,
      chunkLines: 400,
      contextLimit: true,
    });
    expect(result).toContain("showing lines 1-");
    expect(result).toContain("half of the model's context window");
    const content = result.split("\n\n[read_file:")[0];
    expect(await countTokensAsync(content, model.title)).toBeLessThanOrEqual(
      800,
    );
  });

  it("keeps the original whole-file behavior when chunks are off", async () => {
    expect(
      await limitReadFileContent("a.ts", bigFile, model, {
        chunked: false,
        contextLimit: true,
      }),
    ).toBe(await fitFileToHalfOfContext("a.ts", bigFile, model));
    expect(
      await limitReadFileContent("a.ts", bigFile, model, {
        chunked: false,
        contextLimit: false,
      }),
    ).toBe(bigFile);
  });
});
