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
    "keeps the security decision %s in allow-all mode",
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
      expect(result[0].policy).toBe(policy);
    },
  );

  it.each(["disabled", "allowedWithPermission", "allowedWithoutPermission"])(
    "ignores approval prompts in auto mode for %s decisions",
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
});
