import { describe, expect, it } from "vitest";
import { createTabHistory, rememberRecentTab, type TabVisit } from "./history";

const notes = { workspaceKey: "host:one", tabId: "notes" };
const draft = { workspaceKey: "host:one", tabId: "draft" };
const inbox = { workspaceKey: "host:two", tabId: "notes" };

function setup(...visits: TabVisit[]) {
  const history = createTabHistory();
  visits.forEach(history.record);
  function move(direction: -1 | 1, closed?: TabVisit) {
    let opened: TabVisit | null = null;
    history.move(direction, (tab) => {
      if (tab === closed) return false;
      opened = tab;
      return true;
    });
    if (opened) history.record(opened);
    return opened;
  }
  return { ...history, back: (closed?: TabVisit) => move(-1, closed), forward: () => move(1) };
}

describe("workspace tab history", () => {
  it("tracks successive visits across workspaces even when tab IDs match", () => {
    const history = setup(notes, { ...notes }, draft, notes, inbox);
    expect(history.back()).toEqual(notes);
    expect(history.back()).toEqual(draft);
    expect(history.back()).toEqual(notes);
    expect(history.back()).toBeNull();
    expect(history.forward()).toEqual(draft);
    expect(history.forward()).toEqual(notes);
    expect(history.forward()).toEqual(inbox);
    expect(history.forward()).toBeNull();
  });

  it("keeps forward history on repeated focus and discards it on a new visit", () => {
    const history = setup(notes, draft, inbox);
    expect(history.back()).toEqual(draft);
    history.record({ ...draft });
    expect(history.forward()).toEqual(inbox);
    expect(history.back()).toEqual(draft);
    history.record(notes);
    expect(history.forward()).toBeNull();
    expect(history.back()).toEqual(draft);
  });

  it("skips closed tabs and duplicates of the current destination", () => {
    const history = setup(inbox, notes, draft, notes);
    expect(history.back(draft)).toEqual(inbox);
    expect(history.forward()).toEqual(notes);
  });

  it("steps from the pending visit when two presses precede a commit", () => {
    const history = setup(notes, draft, inbox);
    history.move(-1, () => true);
    expect(history.back()).toEqual(notes);
    expect(history.forward()).toEqual(draft);
  });

  it("keeps the forward path when both pending visits commit in order", () => {
    const history = setup(notes, draft, inbox);
    history.move(-1, () => true);
    history.move(-1, () => true);
    history.record(draft);
    history.record(notes);
    expect(history.forward()).toEqual(draft);
    expect(history.forward()).toEqual(inbox);
  });

  it("orders unique tabs by last visit even when going back", () => {
    const recent = [notes, draft, inbox, draft, { ...notes }].reduce<TabVisit[]>(
      rememberRecentTab,
      [],
    );
    expect(recent).toEqual([notes, draft, inbox]);
  });
});
