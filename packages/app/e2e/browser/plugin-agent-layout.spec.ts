import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { z } from "zod";
import { test, expect } from "../support/fixtures";
import { runCommand } from "../support/helpers/command-center";
import { getE2EDaemonPort, getE2EMcpRequestInit } from "../support/helpers/daemon-port";
import { getActiveTabTestId } from "../support/helpers/launcher";
import { openAgentRoute, seedMockAgentWorkspace } from "../support/helpers/mock-agent";
import { approveClientPluginsInUi } from "../support/helpers/plugin-execution-approval";
import { copyPluginExample, withInstalledPreparedPlugins } from "../support/helpers/plugin-fixture";

test.use({
  e2eInjectPaseoTools: true,
  e2eDaemonConfig: {
    pluginsEnabled: true,
    agents: {
      providers: {
        codex: {
          enabled: true,
          command: [process.execPath, path.resolve("e2e/fixtures/catalog-codex.mjs")],
        },
      },
    },
  },
});

test("an existing agent reorders a connected window without switching tabs and loses access on disconnect", async ({
  page,
}) => {
  const example = await copyPluginExample("agent-layout");
  const other = await seedMockAgentWorkspace({ repoPrefix: "agent-layout-", title: "Other" });
  try {
    const { workspaceId } = other;
    const agent = await other.client.createAgent({
      provider: "codex",
      cwd: other.cwd,
      workspaceId,
      title: "Organizer",
      model: "gpt-6.1-sol",
      initialPrompt: "Ready?",
    });
    await other.client.waitForAgentUpsert(
      agent.id,
      (snapshot) => snapshot.status === "idle",
      15000,
    );
    await withInstalledPreparedPlugins(
      [{ id: "agent-layout", directory: example.directory }],
      async () => {
        const mcp = new Client({ name: "agent-layout-e2e", version: "1" });
        try {
          await other.client.sendAgentMessage(agent.id, "Check your tools.");
          await openAgentRoute(page, { workspaceId, agentId: agent.id });
          await approveClientPluginsInUi(page, ["agent-layout"]);
          const tabs = page
            .locator('[data-testid^="workspace-tab-agent_"]')
            .filter({ visible: true });
          await expect(tabs).toHaveCount(2);
          const titles = await tabs.allTextContents();
          await mcp.connect(
            new StreamableHTTPClientTransport(
              new URL(
                `http://127.0.0.1:${getE2EDaemonPort()}/_internal/mcp/agents?callerAgentId=${agent.id}`,
              ),
              { requestInit: getE2EMcpRequestInit() },
            ),
          );
          const inspect = () =>
            mcp.callTool({ name: "inspect_layout", arguments: { workspaceId } });
          expect(await inspect()).toMatchObject({
            isError: true,
            content: [{ text: expect.stringContaining("No window connected") }],
          });
          await runCommand(page, "Allow this agent to arrange this window");
          await expect
            .poll(async () => (await inspect()).structuredContent)
            .toMatchObject({ workspaceId });
          const sidebar = await mcp.callTool({ name: "inspect_layout", arguments: {} });
          expect(sidebar.structuredContent).toMatchObject({
            projects: [{ workspaces: [{ id: workspaceId }] }],
          });
          const [pane] = z
            .object({ panes: z.array(z.object({ id: z.string(), tabIds: z.array(z.string()) })) })
            .parse((await inspect()).structuredContent).panes;
          const target = { kind: "tabs", workspaceId, paneId: pane.id };
          const reorder = (ids: string[]) =>
            mcp.callTool({ name: "reorder_layout", arguments: { target, ids } });
          expect(await reorder(["gone"])).toMatchObject({ isError: true });
          const reversed = pane.tabIds.toReversed();
          expect((await reorder(reversed)).structuredContent).toMatchObject({
            panes: [{ tabIds: reversed }],
          });
          await expect.poll(() => tabs.allTextContents()).toEqual(titles.toReversed());
          expect(await getActiveTabTestId(page)).toContain(agent.id);
          await runCommand(page, "Stop this agent arranging this window");
          await expect.poll(async () => (await inspect()).isError).toBe(true);
        } finally {
          await mcp.close();
        }
      },
    );
  } finally {
    await other.cleanup();
    await example.cleanup();
  }
});
