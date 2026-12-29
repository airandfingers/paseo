import { useEffect } from "react";
import { hasActiveOverlay } from "@/keyboard";
import { isImeComposingKeyboardEvent } from "@/utils/keyboard-ime";
import { getShortcutOs } from "@/utils/shortcut-platform";
import { isFindShortcut } from "./find-shortcut";
import type { PaneFindShortcutInput } from "./shortcut";

const FIND_COMMAND = "paseo:find";

/** Give the same active pane first refusal when Electron's Edit menu takes the keystroke. */
export function requestPaneFind(): boolean {
  return !document.dispatchEvent(new Event(FIND_COMMAND, { cancelable: true }));
}

// Cmd/Ctrl+F opens find even when focus is outside the pane content.
export function usePaneFindShortcut({
  active,
  onShortcut,
  capture = false,
}: PaneFindShortcutInput): void {
  useEffect(() => {
    if (!active) return;
    function onFind(event: Event) {
      if (!event.defaultPrevented && !hasActiveOverlay() && onShortcut()) event.preventDefault();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (isImeComposingKeyboardEvent(event)) return;
      if (isFindShortcut(event, { isMac: getShortcutOs() === "mac" })) onFind(event);
    }
    document.addEventListener(FIND_COMMAND, onFind);
    document.addEventListener("keydown", onKeyDown, capture);
    return () => {
      document.removeEventListener(FIND_COMMAND, onFind);
      document.removeEventListener("keydown", onKeyDown, capture);
    };
  }, [active, capture, onShortcut]);
}
