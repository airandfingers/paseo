import type { PluginClientContext } from "@getpaseo/plugin/client";
import { resolveProjectSort } from "@/components/sidebar/sidebar-sort";
import {
  appendMissingOrderKeys,
  buildSidebarWorkspacePlacementModel,
  type SidebarWorkspacePlacement,
} from "@/hooks/sidebar-workspaces-view-model";
import { buildPinnedSidebarKeys, splitPinnedSidebarGroups } from "@/hooks/use-sidebar-pins";
import { useSessionStore } from "@/stores/session-store";
import {
  composeWorkspaceStructure,
  selectHasHydratedWorkspaces,
  selectWorkspace,
  selectWorkspaceStructure,
} from "@/stores/session-store-hooks/selectors";
import { useSidebarOrderStore } from "@/stores/sidebar-order-store";
import { useSidebarViewStore } from "@/stores/sidebar-view-store";
import { workspaceRef } from "@/workspace/ref";
import { validateOrder } from "./validate-order";

// A host may share a section with other hosts. Only replace its own slots in the persisted list.
function rearrange(stored: string[], rows: { id: string; key: string }[], ids: readonly string[]) {
  validateOrder(
    rows.map((row) => row.id),
    ids,
  );
  const byId = new Map(rows.map((row) => [row.id, row.key]));
  const keys = new Set(byId.values());
  const all = appendMissingOrderKeys({ currentOrder: stored, visibleKeys: [...keys] });
  let index = 0;
  return all.map((key) => (keys.has(key) ? byId.get(ids[index++])! : key));
}

export function createPluginSidebarOrder(
  serverId: string,
  isStopped: () => boolean,
): PluginClientContext["sidebarOrder"] {
  function read() {
    if (isStopped()) throw new Error("Plugin stopped");
    const state = useSessionStore.getState();
    if (
      !selectHasHydratedWorkspaces(state, serverId) ||
      !useSidebarOrderStore.persist.hasHydrated() ||
      !useSidebarViewStore.persist.hasHydrated()
    )
      throw new Error("The sidebar is still loading");
    const store = useSidebarOrderStore.getState();
    const { groupMode, workspaceSort } = useSidebarViewStore.getState();
    const groupedByProject = groupMode === "project";
    const manualWorkspaceOrder = groupedByProject && workspaceSort === "manual";
    const serverIds = [serverId];
    const structure = composeWorkspaceStructure({
      structure: selectWorkspaceStructure(
        state,
        serverIds,
        groupedByProject ? resolveProjectSort(workspaceSort) : undefined,
      ),
      projectOrder: store.projectOrder,
      workspaceOrderByProject: manualWorkspaceOrder ? store.workspaceOrderByProject : undefined,
    });
    const model = buildSidebarWorkspacePlacementModel({ ...structure, serverIds });
    const { unpinnedProjects, pinnedChats, unpinnedUnownedWorkspaces } = splitPinnedSidebarGroups({
      ...model,
      pinnedWorkspaceOrder: store.pinnedWorkspaceOrder,
      keys: buildPinnedSidebarKeys(
        model.workspaces,
        new Map([[serverId, state.sessions[serverId].workspaces]]),
      ),
    });
    function workspace({ workspaceId: id }: SidebarWorkspacePlacement) {
      return { id, name: selectWorkspace(state, serverId, id)?.name ?? id };
    }
    const projects = unpinnedProjects.map((project) => ({
      id: project.hosts[0].projectId,
      name: project.projectName,
      workspaces: project.workspaces.map(workspace),
    }));
    const snapshot = {
      groupedByProject,
      manualWorkspaceOrder,
      projects,
      pinned: pinnedChats.map(workspace),
      unowned: unpinnedUnownedWorkspaces.map(workspace),
    };
    return { store, snapshot, unpinnedProjects };
  }

  function keyed({ id }: { id: string }) {
    return { id, key: workspaceRef(serverId, id).key };
  }

  return {
    get: () => read().snapshot,
    reorderProjects(ids) {
      const { store, snapshot, unpinnedProjects } = read();
      if (!snapshot.groupedByProject) throw new Error("Group the sidebar by Project first");
      const rows = unpinnedProjects.map((project) => ({
        id: project.hosts[0].projectId,
        key: project.viewKey,
      }));
      store.setProjectOrder(rearrange(store.projectOrder, rows, ids));
    },
    reorderWorkspaces(projectId, ids) {
      const { store, snapshot, unpinnedProjects } = read();
      if (!snapshot.manualWorkspaceOrder)
        throw new Error("Group by Project and select Manual sort first");
      const index = snapshot.projects.findIndex((project) => project.id === projectId);
      if (index < 0) throw new Error("Unknown project");
      const key = unpinnedProjects[index].viewKey;
      store.setWorkspaceOrder(
        key,
        rearrange(
          store.getWorkspaceOrder(key),
          snapshot.projects[index].workspaces.map(keyed),
          ids,
        ),
      );
    },
    reorderPins(ids) {
      const { store, snapshot } = read();
      store.setPinnedWorkspaceOrder(
        rearrange(store.pinnedWorkspaceOrder, snapshot.pinned.map(keyed), ids),
      );
    },
  };
}
