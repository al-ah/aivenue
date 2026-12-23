import { expect, it } from "vitest";
import { isApprovalKeyTarget } from "./LumpToolbar";

it("only accepts deliberate keyboard input from the composer", () => {
  const editor = document.createElement("div");
  const button = document.createElement("button");
  function eligible(target: HTMLElement, options: KeyboardEventInit = {}) {
    const event = new KeyboardEvent("keydown", { key: "Enter", ...options });
    target.dispatchEvent(event);
    return isApprovalKeyTarget(event, editor);
  }
  expect(eligible(button)).toBe(false);
  expect(eligible(editor, { repeat: true })).toBe(false);
  expect(eligible(editor, { isComposing: true })).toBe(false);
  expect(eligible(editor)).toBe(true);
});
