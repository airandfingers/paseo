import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { useSessionStore } from "@/stores/session-store";
import { selectWorkspace } from "@/stores/session-store-hooks/selectors";
import { findTabWithPane } from "@/stores/workspace-layout-actions";
import {
  findPaneById,
  selectFocusedPaneId,
  useWorkspaceLayoutStore,
  type WorkspaceLayoutStore,
} from "@/stores/workspace-layout-store";
import { workspaceRef, workspaceRefFromKey } from "@/workspace/ref";
import type { WorkspaceTab } from "@/workspace-tabs/model";
import { createTabHistory, type TabVisit } from "./history";
import { recordRecentTab, useRecentTabs } from "./recent";

const history = createTabHistory();
const MAX_VISIBLE_TABS = 5;

export function useRecordTabVisit(workspaceKey: string, tabId: string | null) {
  useEffect(() => {
    if (!tabId) return;
    const visit = { workspaceKey, tabId };
    history.record(visit);
    recordRecentTab(visit);
  }, [workspaceKey, tabId]);
}

function visibleTab(state: WorkspaceLayoutStore, { workspaceKey, tabId }: TabVisit) {
  const layout = state.layoutByWorkspace[workspaceKey];
  const match = layout && findTabWithPane(layout.root, tabId);
  if (!match || match.pane.hidden) return null;
  const { target } = match.tab;
  if (
    target.kind === "agent" &&
    state.hiddenAgentIdsByWorkspace[workspaceKey]?.has(target.agentId)
  ) {
    return null;
  }
  return match.tab;
}

export function useRecentWorkspaceTabs(workspaceKey: string): readonly WorkspaceTab[] {
  const visits = useRecentTabs((state) => state.visits);
  return useWorkspaceLayoutStore(
    useShallow((state) => {
      const layout = state.layoutByWorkspace[workspaceKey];
      if (!layout) return [];
      const pane = findPaneById(layout.root, selectFocusedPaneId(state, workspaceKey));
      const tabs: WorkspaceTab[] = [];
      const ids = new Set(
        visits.filter((v) => v.workspaceKey === workspaceKey).map((v) => v.tabId),
      );
      if (pane?.focusedTabId) ids.add(pane.focusedTabId);
      for (const tabId of ids) {
        const tab = visibleTab(state, { workspaceKey, tabId });
        if (!tab || tab.target.kind === "new_tab") continue;
        tabs.push(tab);
        if (tabs.length === MAX_VISIBLE_TABS) break;
      }
      return tabs;
    }),
  );
}

export function openWorkspaceTab(input: {
  serverId: string;
  workspaceId: string;
  tabId: string;
}): boolean {
  const { serverId, workspaceId, tabId } = input;
  const workspace = selectWorkspace(useSessionStore.getState(), serverId, workspaceId);
  if (!workspace || workspace.archivingAt) return false;
  const workspaceKey = workspaceRef(serverId, workspaceId).key;
  if (!visibleTab(useWorkspaceLayoutStore.getState(), { workspaceKey, tabId })) return false;
  navigateToWorkspace({ serverId, workspaceId, existingTabId: tabId });
  return true;
}

export function navigateTabHistory(direction: -1 | 1) {
  history.move(direction, ({ workspaceKey, tabId }) => {
    const workspace = workspaceRefFromKey(workspaceKey);
    return workspace !== null && openWorkspaceTab({ ...workspace, tabId });
  });
}
