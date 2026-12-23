import type { Tool } from "core";

export function mockTools(...names: string[]): Tool[] {
  return names.map((name) => ({
    type: "function",
    function: { name },
    displayTitle: name,
    readonly: false,
    group: "test",
    defaultToolPolicy: "allowedWithPermission",
  }));
}
