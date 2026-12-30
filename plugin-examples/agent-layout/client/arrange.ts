import type { PluginClientContext } from "@getpaseo/plugin/client";
import type { LayoutCommand } from "../shared/layout";

export function arrange(client: PluginClientContext, command: LayoutCommand) {
  if ("target" in command) {
    const { target, ids } = command;
    switch (target.kind) {
      case "tabs": {
        const layout = client.workspaceLayout(target.workspaceId);
        layout.reorderTabs(target.paneId, ids);
        return readTabs(client, target.workspaceId);
      }
      case "projects":
        client.sidebarOrder.reorderProjects(ids);
        break;
      case "workspaces":
        client.sidebarOrder.reorderWorkspaces(target.projectId, ids);
        break;
      case "pins":
        client.sidebarOrder.reorderPins(ids);
        break;
    }
  } else if (command.workspaceId) {
    return readTabs(client, command.workspaceId);
  }
  return client.sidebarOrder.get();
}

function readTabs(client: PluginClientContext, workspaceId: string) {
  const { panes, tabs, focusedTabId } = client.workspaceLayout(workspaceId).get();
  if (!panes.length) throw new Error("Workspace unavailable in this window");
  return {
    workspaceId,
    panes,
    focusedTabId,
    tabs: tabs.map(({ id, title, panelId, paneId, modified, params }) => ({
      id,
      title,
      panelId,
      paneId,
      modified,
      agentId: panelId === "paseo/agent" ? params.agentId : undefined,
    })),
  };
}
