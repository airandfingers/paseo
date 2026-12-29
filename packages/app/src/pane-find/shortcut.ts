export interface PaneFindShortcutInput {
  active: boolean;
  /** Capture before focused text fields stop bubbling the keystroke. */
  capture?: boolean;
  /** Returns false when Find cannot open, so the key keeps its default action. */
  onShortcut(): boolean;
}

// Outside web and GPUI there is no find shortcut listener here.
export function usePaneFindShortcut(_input: PaneFindShortcutInput): void {}
