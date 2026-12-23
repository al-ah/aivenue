import { describe, expect, test } from "vitest";
import { getItemFilePath, isFilePathMatch } from "./SubmenuContextProviders";

const FILE_PATH = "gui/src/components/mainInput/AtMentionDropdown/index.tsx";

describe("isFilePathMatch", () => {
  it("preserves camel-case boundaries from indexed metadata", () => {
    const path = getItemFilePath({
      id: "file",
      providerTitle: "file",
      title: "UserSettings.tsx",
      description: "src",
      metadata: { relativePath: "src\\UserSettings.tsx" },
    });
    expect(isFilePathMatch(path, "settings")).toBe(true);
  });

  test("matches by folder name", () => {
    expect(isFilePathMatch(FILE_PATH, "AtMentionDropdown")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "components")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "utils")).toBe(false);
  });

  test("matches relative paths in order and contiguously", () => {
    expect(isFilePathMatch(FILE_PATH, "src/components")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "mainInput/AtMentionDropdown")).toBe(
      true,
    );
    expect(isFilePathMatch(FILE_PATH, "components/AtMentionDropdown")).toBe(
      false,
    );
    expect(isFilePathMatch(FILE_PATH, "gui\\src")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "gui/components")).toBe(false);
  });

  test("matches folder paths with a trailing slash", () => {
    expect(isFilePathMatch(FILE_PATH, "gui/src/")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "src/components/")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "gui/sr/")).toBe(false);
  });

  test("matches camelCase segments and tokens", () => {
    expect(isFilePathMatch(FILE_PATH, "AtMention")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "MentionDropdown")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "mainInput")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "input")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "dropdown")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "Drop")).toBe(true);
    expect(isFilePathMatch(FILE_PATH, "missingToken")).toBe(false);
  });
});
