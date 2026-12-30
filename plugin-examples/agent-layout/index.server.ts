import { defineAgentTool, type PluginServerContext } from "@getpaseo/plugin/server";
import { inspect, reorder } from "./shared/layout";
import { connectWindows } from "./server/windows";

export default function contribute(server: PluginServerContext) {
  const { run, dispose } = connectWindows(server);
  const tools = [
    defineAgentTool({
      name: "inspect_layout",
      description:
        "Read the connected window's project, workspace and pin order, or the panes and open tabs in one workspace.",
      input: inspect,
      execute: (input, { agent, signal }) => run(agent.id, input, signal),
    }),
    defineAgentTool({
      name: "reorder_layout",
      description:
        "Reorder one list from inspect_layout. Supply every current ID once. Workspaces require manual project sorting. Does not change focus or close tabs.",
      input: reorder,
      execute: (input, { agent, signal }) => run(agent.id, input, signal),
    }),
  ];
  server.addHook("agent.open.before", async ({ request }) => {
    if (!request.capabilities.tools) return;
    return { ...request, tools: [...request.tools, ...tools] };
  });
  return dispose;
}
