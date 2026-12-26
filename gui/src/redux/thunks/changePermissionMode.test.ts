import { beforeEach, expect, it, vi } from "vitest";
import { MockIdeMessenger } from "../../context/MockIdeMessenger";
import { mockTools } from "../../pages/gui/chat-tests/mockTools";
import { updateConfig } from "../slices/configSlice";
import { newSession, updateApplyState } from "../slices/sessionSlice";
import { setupStore } from "../store";
import { callToolById } from "./callToolById";
import { changePermissionMode } from "./changePermissionMode";

vi.mock("./callToolById", () => ({
  callToolById: vi.fn(() => () => ({ unwrap: async () => undefined })),
}));

beforeEach(() => vi.clearAllMocks());

function setup() {
  const ideMessenger = new MockIdeMessenger();
  const post = vi.spyOn(ideMessenger, "post");
  const store = setupStore({ ideMessenger });
  const config = store.getState().config.config;
  const tools = mockTools("safe", "ask", "blocked");
  store.dispatch(
    updateConfig({
      ...config,
      tools,
      selectedModelByRole: {
        ...config.selectedModelByRole,
        chat: {
          model: "mock",
          provider: "mock",
          title: "Mock",
          underlyingProviderName: "mock",
        },
      },
    }),
  );
  store.dispatch(
    newSession({
      title: "Test",
      sessionId: "test",
      workspaceDirectory: "",
      history: [
        {
          contextItems: [],
          message: { role: "assistant", content: "" },
          toolCallStates: tools.map((tool) => ({
            status: "generated" as const,
            toolCallId: tool.function.name,
            toolCall: {
              id: tool.function.name,
              type: "function" as const,
              function: { name: tool.function.name, arguments: "{}" },
            },
            parsedArgs: {},
          })),
        },
      ],
    }),
  );
  return { store, ideMessenger, post };
}

it("approves pending safe and ask tools in allow-all mode but skips disabled ones", async () => {
  const { store, ideMessenger, post } = setup();
  ideMessenger.responseHandlers["tools/evaluatePolicy"] = async ({
    toolName,
  }) => ({
    policy:
      toolName === "safe"
        ? "allowedWithoutPermission"
        : toolName === "ask"
          ? "allowedWithPermission"
          : "disabled",
  });
  store.dispatch(
    updateApplyState({
      streamId: "ready",
      filepath: "file.ts",
      status: "done",
    }),
  );
  store.dispatch(updateApplyState({ streamId: "other", status: "streaming" }));
  await store.dispatch(changePermissionMode("allowAll")).unwrap();
  await store.dispatch(changePermissionMode("allowAll")).unwrap();
  expect(callToolById).toHaveBeenCalledTimes(2);
  expect(callToolById).toHaveBeenCalledWith({
    toolCallId: "safe",
    isAutoApproved: true,
  });
  expect(callToolById).toHaveBeenCalledWith({
    toolCallId: "ask",
    isAutoApproved: true,
  });
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith("acceptDiff", {
    filepath: "file.ts",
    streamId: "ready",
  });
});

it("approves pending safe tools in Skip Ask First mode but still asks for security checks", async () => {
  const { store, ideMessenger, post } = setup();
  ideMessenger.responseHandlers["tools/evaluatePolicy"] = async ({
    toolName,
  }) => ({
    policy:
      toolName === "safe"
        ? "allowedWithoutPermission"
        : toolName === "ask"
          ? "allowedWithPermission"
          : "disabled",
  });
  store.dispatch(
    updateApplyState({
      streamId: "ready",
      filepath: "file.ts",
      status: "done",
    }),
  );
  await store.dispatch(changePermissionMode("auto")).unwrap();
  expect(callToolById).toHaveBeenCalledTimes(1);
  expect(callToolById).toHaveBeenCalledWith({
    toolCallId: "safe",
    isAutoApproved: true,
  });
  expect(post).toHaveBeenCalledWith("acceptDiff", {
    filepath: "file.ts",
    streamId: "ready",
  });
});

it("discards approvals if the user leaves the chat", async () => {
  const { store } = setup();
  const pending = store.dispatch(changePermissionMode("allowAll"));
  store.dispatch(newSession(undefined));
  await pending.unwrap();
  expect(callToolById).not.toHaveBeenCalled();
});

it("does not execute after permissions are revoked during evaluation", async () => {
  const { store } = setup();
  const pending = store.dispatch(changePermissionMode("allowAll"));
  await store.dispatch(changePermissionMode("default")).unwrap();
  await pending.unwrap();
  expect(callToolById).not.toHaveBeenCalled();
});
