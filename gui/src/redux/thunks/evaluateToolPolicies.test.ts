import type { Tool, ToolCallState } from "core";
import { describe, expect, it, vi } from "vitest";
import type { IIdeMessenger } from "../../context/IdeMessenger";
import { evaluateToolPolicies } from "./evaluateToolPolicies";

describe("session tool permissions", () => {
  const tool = {
    function: { name: "testTool" },
    defaultToolPolicy: "allowedWithPermission",
  } as Tool;
  const call = {
    toolCallId: "test",
    toolCall: { function: tool.function },
    parsedArgs: {},
  } as ToolCallState;

  it.each(["disabled", "allowedWithPermission", "allowedWithoutPermission"])(
    "keeps the security decision %s in Skip Ask First mode",
    async (policy) => {
      const request = vi
        .fn()
        .mockResolvedValue({ status: "success", content: { policy } });
      const result = await evaluateToolPolicies(
        vi.fn(),
        { request } as unknown as IIdeMessenger,
        [tool],
        [call],
        {},
        "auto",
      );
      expect(request).toHaveBeenCalledWith(
        "tools/evaluatePolicy",
        expect.objectContaining({ basePolicy: "allowedWithoutPermission" }),
      );
      expect(result[0].policy).toBe(policy);
    },
  );

  it.each(["disabled", "allowedWithPermission", "allowedWithoutPermission"])(
    "ignores approval prompts in Allow all mode for %s decisions",
    async (policy) => {
      const request = vi
        .fn()
        .mockResolvedValue({ status: "success", content: { policy } });
      const result = await evaluateToolPolicies(
        vi.fn(),
        { request } as unknown as IIdeMessenger,
        [tool],
        [call],
        {},
        "allowAll",
      );
      expect(request).toHaveBeenCalledWith(
        "tools/evaluatePolicy",
        expect.objectContaining({ basePolicy: "allowedWithoutPermission" }),
      );
      expect(result[0].policy).toBe(
        policy === "disabled" ? "disabled" : "allowedWithoutPermission",
      );
    },
  );

  it("does not grant access to disabled or missing tools", async () => {
    const request = vi.fn();
    const messenger = { request } as unknown as IIdeMessenger;
    const disabled = await evaluateToolPolicies(
      vi.fn(),
      messenger,
      [tool],
      [call],
      { testTool: "disabled" },
      "allowAll",
    );
    const missing = await evaluateToolPolicies(
      vi.fn(),
      messenger,
      [],
      [call],
      {},
      "allowAll",
    );
    expect([disabled[0].policy, missing[0].policy]).toEqual([
      "disabled",
      "disabled",
    ]);
    expect(request).not.toHaveBeenCalled();
  });

  const editTool = {
    function: { name: "edit_existing_file" },
    defaultToolPolicy: "allowedWithPermission",
  } as Tool;
  const editCall = {
    toolCallId: "edit",
    status: "generated",
    toolCall: { function: editTool.function },
    parsedArgs: { filepath: "outside.txt", changes: "x" },
    processedArgs: {
      resolvedPath: {
        uri: "file:///outside.txt",
        displayPath: "/outside.txt",
        isAbsolute: true,
        isWithinWorkspace: false,
      },
    },
  } as unknown as ToolCallState;

  it("asks for an outside-workspace edit in Skip Ask First", async () => {
    const request = vi.fn().mockResolvedValue({
      status: "success",
      content: { policy: "allowedWithPermission" },
    });
    const result = await evaluateToolPolicies(
      vi.fn(),
      { request } as unknown as IIdeMessenger,
      [editTool],
      [editCall],
      {},
      "auto",
    );
    expect(request).toHaveBeenCalledWith(
      "tools/evaluatePolicy",
      expect.objectContaining({
        toolName: "edit_existing_file",
        basePolicy: "allowedWithoutPermission",
        processedArgs: editCall.processedArgs,
      }),
    );
    expect(result[0].policy).toBe("allowedWithPermission");
  });

  it("runs an outside-workspace edit in Allow all", async () => {
    const request = vi.fn().mockResolvedValue({
      status: "success",
      content: { policy: "allowedWithPermission" },
    });
    const result = await evaluateToolPolicies(
      vi.fn(),
      { request } as unknown as IIdeMessenger,
      [editTool],
      [editCall],
      {},
      "allowAll",
    );
    expect(result[0].policy).toBe("allowedWithoutPermission");
  });

  it("keeps an inside-workspace edit automatic in Skip Ask First", async () => {
    const request = vi.fn().mockResolvedValue({
      status: "success",
      content: { policy: "allowedWithoutPermission" },
    });
    const result = await evaluateToolPolicies(
      vi.fn(),
      { request } as unknown as IIdeMessenger,
      [editTool],
      [editCall],
      {},
      "auto",
    );
    expect(result[0].policy).toBe("allowedWithoutPermission");
  });

  it("keeps default-mode edits as an accepted diff", async () => {
    const request = vi.fn();
    const result = await evaluateToolPolicies(
      vi.fn(),
      { request } as unknown as IIdeMessenger,
      [editTool],
      [editCall],
      {},
      "default",
    );
    expect(result[0].policy).toBe("allowedWithoutPermission");
    expect(request).not.toHaveBeenCalled();
  });
});
