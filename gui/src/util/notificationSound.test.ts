import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const createOscillator = vi.fn(() => ({
  type: "sine",
  frequency: { value: 0 },
  connect: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
}));
const createGain = vi.fn(() => ({
  gain: {
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  },
  connect: vi.fn(),
}));

let initialState = "running";
const audioContextInstances: MockAudioContext[] = [];

class MockAudioContext {
  state = initialState;
  currentTime = 0;
  destination = {};
  resume = vi.fn(async () => {
    this.state = "running";
  });
  createOscillator = createOscillator;
  createGain = createGain;

  constructor() {
    audioContextInstances.push(this);
  }
}

describe("playApprovalSound", () => {
  beforeEach(() => {
    vi.resetModules();
    initialState = "running";
    audioContextInstances.length = 0;
    createOscillator.mockClear();
    createGain.mockClear();
    vi.stubGlobal("AudioContext", MockAudioContext);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("plays the sound by default", async () => {
    const { playApprovalSound } = await import("./notificationSound");

    playApprovalSound();

    expect(createOscillator).toHaveBeenCalledTimes(2);
  });

  test("does not play when disabled", async () => {
    const { playApprovalSound } = await import("./notificationSound");

    playApprovalSound(false);

    expect(createOscillator).not.toHaveBeenCalled();
  });

  test("plays when explicitly enabled", async () => {
    const { playApprovalSound } = await import("./notificationSound");

    playApprovalSound(true);

    expect(createOscillator).toHaveBeenCalledTimes(2);
  });

  test("resumes a suspended context and schedules notes right away", async () => {
    initialState = "suspended";
    const { playApprovalSound } = await import("./notificationSound");

    playApprovalSound(true);

    expect(audioContextInstances[0].resume).toHaveBeenCalledTimes(1);
    expect(createOscillator).toHaveBeenCalledTimes(2);
  });

  test("recreates a closed audio context", async () => {
    const { playApprovalSound } = await import("./notificationSound");

    playApprovalSound(true);
    audioContextInstances[0].state = "closed";
    playApprovalSound(true);

    expect(audioContextInstances).toHaveLength(2);
    expect(createOscillator).toHaveBeenCalledTimes(4);
  });

  test("plays a quiet tick for a tool call without approval", async () => {
    const { playToolCallSound } = await import("./notificationSound");

    playToolCallSound(true);

    expect(createOscillator).toHaveBeenCalledTimes(2);
  });
});
