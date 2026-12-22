export interface ShortcutItem {
  readonly key: string;
  readonly description: string;
}

export const SHORTCUTS: readonly ShortcutItem[] = [
  { key: "/", description: "Focus city search" },
  { key: "U", description: "Toggle °C / °F units" },
  { key: "?", description: "Show keyboard shortcuts" },
];

export type ShortcutAction = "focus-search" | "toggle-units" | "toggle-help";

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return target.closest('[contenteditable="true"], [contenteditable=""]') !== null;
}

export function resolveShortcut(event: {
  key: string;
  defaultPrevented?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target: EventTarget | null;
}): ShortcutAction | null {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isEditableTarget(event.target)) return null;
  if (event.key === "/") return "focus-search";
  if (event.key === "u" || event.key === "U") return "toggle-units";
  if (event.key === "?") return "toggle-help";
  return null;
}
