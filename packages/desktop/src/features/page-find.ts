interface Page {
  findInPage(query: string, options: Electron.FindInPageOptions): number;
  stopFindInPage(action: "clearSelection"): void;
  on(event: "found-in-page", listener: FindListener): void;
  off(event: "found-in-page", listener: FindListener): void;
  on(event: "before-input-event", listener: InputListener): void;
  off(event: "before-input-event", listener: InputListener): void;
  on(event: "destroyed", listener: () => void): void;
  off(event: "destroyed", listener: () => void): void;
}

type FindListener = (event: unknown, result: Electron.Result) => void;
type InputListener = (event: { preventDefault(): void }, input: Electron.Input) => void;
const pending = new WeakMap<Page, () => void>();

export interface PageFindRequest {
  query: string;
  forward: boolean;
  restart: boolean;
}

export async function findInPage(
  page: Page,
  { query, forward, restart }: PageFindRequest,
): Promise<{ current: number; total: number } | null> {
  pending.get(page)?.();
  if (!query) {
    page.stopFindInPage("clearSelection");
    return { current: 0, total: 0 };
  }
  // Electron calls the flag that starts a new search session "findNext".
  const id = page.findInPage(query, { forward, findNext: restart });
  return new Promise((resolve, reject) => {
    function cleanup() {
      clearTimeout(timeout);
      pending.delete(page);
      page.off("before-input-event", onInput);
      page.off("found-in-page", found);
      page.off("destroyed", closed);
    }
    function cancel() {
      cleanup();
      resolve(null);
    }
    // A sandboxed preview can receive focus during a search. Its keys never reach the host DOM.
    const onInput: InputListener = (event, input) => {
      if (input.type !== "keyDown" || input.key !== "Escape" || input.isComposing) return;
      event.preventDefault();
      cancel();
      page.stopFindInPage("clearSelection");
    };
    function found(_event: unknown, result: Electron.Result) {
      if (result.requestId !== id || !result.finalUpdate) return;
      cleanup();
      resolve({ current: result.activeMatchOrdinal, total: result.matches });
    }
    function closed() {
      cleanup();
      reject(new Error("Page closed"));
    }
    // A navigation can cancel the search without a final result.
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Page search timed out"));
    }, 5000);
    pending.set(page, cancel);
    page.on("before-input-event", onInput);
    page.on("found-in-page", found);
    page.on("destroyed", closed);
  });
}
