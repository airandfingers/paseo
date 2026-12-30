import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import { findInPage } from "./page-find.js";

class Page extends EventEmitter {
  calls: unknown[] = [];

  findInPage(query: string, options: Electron.FindInPageOptions): number {
    this.calls.push({ query, ...options });
    return this.calls.length;
  }

  stopFindInPage(action: string): void {
    this.calls.push(action);
  }

  report(requestId: number, finalUpdate: boolean, activeMatchOrdinal: number): void {
    this.emit("found-in-page", {}, { requestId, finalUpdate, activeMatchOrdinal, matches: 2 });
  }
}

describe("desktop page find", () => {
  it("reports only final matches for this request, steps backward, and clears highlights", async () => {
    const page = new Page();
    const initial = findInPage(page, { query: "alpha", forward: true, restart: true });
    page.report(77, true, 2);
    page.report(1, false, 0);
    page.report(1, true, 1);
    expect(await initial).toEqual({ current: 1, total: 2 });
    const previous = findInPage(page, { query: "alpha", forward: false, restart: false });
    page.report(2, true, 2);
    expect(await previous).toEqual({ current: 2, total: 2 });
    await findInPage(page, { query: "", forward: true, restart: true });
    expect(page.calls).toEqual([
      { query: "alpha", findNext: true, forward: true },
      { query: "alpha", findNext: false, forward: false },
      "clearSelection",
    ]);
    expect(page.listenerCount("found-in-page")).toBe(0);
  });

  it("releases pending listeners when a page closes", async () => {
    const page = new Page();
    const pending = findInPage(page, { query: "alpha", forward: true, restart: true });
    page.emit("destroyed");
    await expect(pending).rejects.toThrow("Page closed");
    expect(page.listenerCount("found-in-page")).toBe(0);
  });

  it("lets Escape cancel a pending search while a preview frame has focus", async () => {
    const page = new Page();
    const pending = findInPage(page, { query: "alpha", forward: true, restart: true });
    const event = {
      preventDefault() {
        page.calls.push("preventDefault");
      },
    };
    page.emit("before-input-event", event, { key: "Escape", type: "keyDown" });
    expect(await pending).toBeNull();
    expect(page.calls.slice(1)).toEqual(["preventDefault", "clearSelection"]);
    expect(page.listenerCount("found-in-page")).toBe(0);
    expect(page.listenerCount("before-input-event")).toBe(0);
  });

  it("cancels a pending result immediately when Find closes", async () => {
    const page = new Page();
    const pending = findInPage(page, { query: "alpha", forward: true, restart: true });
    await findInPage(page, { query: "", forward: true, restart: true });
    expect(await pending).toBeNull();
    expect(page.eventNames()).toEqual([]);
  });
});
