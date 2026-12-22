import { describe, expect, test } from "vitest";
import { isRepetitiveText, StreamLoopGuard } from "./loopGuard";

const LOOP_BLOCK =
  'I see the issue. The spec says "نیمه‌ی نخست چرخه = روز" and "نیمه‌ی دوم = شب". So the day should be the first half and night the second half. But my day_night_factor returns 0 for t < 0.45 and 1 for t > 0.55, which means the day portion is only 0.45 and night is 0.45, with twilight in the middle. That is not right.';

describe("isRepetitiveText", () => {
  test("detects an exact repeated block", () => {
    expect(isRepetitiveText("const value = compute();\n".repeat(40))).toBe(
      true,
    );
  });

  test("detects a loop with small wording changes between repeats", () => {
    const prefixes = [
      "I see the issue. ",
      "Actually, let me reconsider. ",
      "But wait, let me think again. ",
      "Hmm, let me reconsider. ",
      "Wait, that is not right. ",
      "Actually, I think the issue is this. ",
    ];
    const text = Array.from(
      { length: 8 },
      (_, index) => `${prefixes[index % prefixes.length]}${LOOP_BLOCK}`,
    ).join("\n\n");

    expect(isRepetitiveText(text)).toBe(true);
  });

  test("detects a repeated long sentence even when other text changes", () => {
    const repeated =
      "The twilight blend is in the 0.45 to 0.55 range and straddles the boundary at 0.5.";
    const text = Array.from(
      { length: 6 },
      (_, index) =>
        `Attempt ${index}: ${repeated} Details ${index} are different.`,
    ).join("\n");

    expect(isRepetitiveText(text)).toBe(true);
  });

  test("does not flag normal prose", () => {
    const text =
      "The day_night_factor function maps the cycle position to a value between zero and one. " +
      "We need to keep the day as the first half of the cycle and the night as the second half. " +
      "The twilight blend should be smooth and should not create a visible seam. " +
      "Also add tests for the boundaries and update the shader uniform when the cycle changes. " +
      "Finally, check that the colors match the design reference in both themes. ".repeat(
        2,
      );

    expect(isRepetitiveText(text)).toBe(false);
  });

  test("does not flag repeated separators or punctuation", () => {
    expect(isRepetitiveText("----\n".repeat(200))).toBe(false);
    expect(isRepetitiveText("========\n".repeat(100))).toBe(false);
  });
});

describe("StreamLoopGuard", () => {
  test("detects a loop while chunks are arriving", () => {
    const guard = new StreamLoopGuard();
    const text = Array.from(
      { length: 8 },
      (_, index) => `Attempt ${index}: ${LOOP_BLOCK}`,
    ).join("\n\n");

    let detected = false;
    for (let i = 0; i < text.length; i += 20) {
      if (guard.push(text.slice(i, i + 20))) {
        detected = true;
        break;
      }
    }

    expect(detected).toBe(true);
  });
});
