import type { PluginClientContext, PluginSubscriptionHandle } from "@getpaseo/plugin/client";
import { arrange } from "./client/arrange";
import { claim, reply, requests } from "./shared/layout";

export default function contribute(client: PluginClientContext) {
  const connected = new Map<string, PluginSubscriptionHandle>();
  client.addCommandCenterItem({
    context: "agent",
    id: "allow",
    icon: "PanelsTopLeft",
    title: "Allow this agent to arrange this window",
    async onSelect({ agent, workspaceLayout }) {
      if (!client.sidebarOrder || !workspaceLayout.reorderTabs) {
        throw new Error("This build of Paseo does not support tab and sidebar ordering.");
      }
      const current = connected.get(agent.id);
      if (current) return current.ready;
      function forget() {
        if (connected.get(agent.id) === stop) connected.delete(agent.id);
      }
      async function handle(requestId: string) {
        if (connected.get(agent.id) !== stop) return;
        const command = await client.rpc(claim, { requestId });
        if (!command || connected.get(agent.id) !== stop) return;
        let result;
        try {
          result = { layout: arrange(client, command) };
        } catch (error) {
          result = { error: error instanceof Error ? error.message : String(error) };
        }
        await client.rpc(reply, { requestId, result });
      }
      const stop = client.subscribe(
        requests,
        { agentId: agent.id },
        ({ requestId }) => {
          void handle(requestId).catch((error) => console.error("Layout request failed", error));
        },
        { onClosed: forget },
      );
      connected.set(agent.id, stop);
      try {
        await stop.ready;
      } catch (error) {
        forget();
        stop();
        throw error;
      }
    },
  });
  client.addCommandCenterItem({
    context: "agent",
    id: "revoke",
    icon: "Unlink",
    title: "Stop this agent arranging this window",
    async onSelect({ agent }) {
      const stop = connected.get(agent.id);
      connected.delete(agent.id);
      await stop?.release();
    },
  });
  return () => {
    for (const stop of connected.values()) stop();
    connected.clear();
  };
}
