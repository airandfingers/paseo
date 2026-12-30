export interface TabVisit {
  workspaceKey: string;
  tabId: string;
}

function sameTab(left: TabVisit | undefined, right: TabVisit): boolean {
  return left?.workspaceKey === right.workspaceKey && left.tabId === right.tabId;
}

const MAX_VISITS = 200;

export function rememberRecentTab(recent: readonly TabVisit[], visit: TabVisit): TabVisit[] {
  return [visit, ...recent.filter((entry) => !sameTab(entry, visit))].slice(0, MAX_VISITS);
}

/** Move the cursor only when the requested screen actually takes focus. */
export function createTabHistory() {
  const entries: TabVisit[] = [];
  let cursor = -1;
  const pending: number[] = [];

  function record(visit: TabVisit) {
    // A rapid sequence can commit each destination or just the last one.
    const match = pending.findLastIndex((index) => sameTab(entries[index], visit));
    if (match !== -1) {
      cursor = pending[match];
      pending.splice(0, match + 1);
      return;
    }
    pending.length = 0;
    if (sameTab(entries[cursor], visit)) return;
    entries.splice(cursor + 1);
    entries.push(visit);
    if (entries.length > MAX_VISITS) entries.shift();
    cursor = entries.length - 1;
  }

  function move(direction: -1 | 1, open: (visit: TabVisit) => boolean) {
    const start = pending.at(-1) ?? cursor;
    for (let i = start + direction; i >= 0 && i < entries.length; i += direction) {
      const entry = entries[i];
      if (sameTab(entries[start], entry)) continue;
      pending.push(i);
      if (open(entry)) return;
      pending.pop();
    }
  }

  return { record, move };
}
