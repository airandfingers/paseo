import { randomUUID } from "node:crypto";
import type { AgentToolResult, PluginServerContext } from "@getpaseo/plugin/server";
import { claim, reply, requests, type LayoutCommand } from "../shared/layout";

const RESPONSE_TIMEOUT_MS = 5000;
interface Pending {
  sessionId: string;
  command: LayoutCommand | null;
  finish: (result: AgentToolResult) => void;
}
type WindowConnection = (command: LayoutCommand, signal: AbortSignal) => Promise<AgentToolResult>;

export function connectWindows(server: PluginServerContext) {
  const windows = new Map<string, WindowConnection>();
  const pending = new Map<string, Pending>();

  server.handle(requests, ({ agentId }, { origin, push, signal }) => {
    const { sessionId } = origin;
    if (!sessionId) throw new Error("A connected Paseo window is required.");
    if (windows.has(agentId)) throw new Error("Disconnect this agent in the other window first.");

    const send: WindowConnection = async (command, cancel) => {
      const requestId = randomUUID();
      const interrupted: AgentToolResult = {
        isError: true,
        text: "Layout request interrupted. Inspect the layout before retrying.",
      };
      if (cancel.aborted || signal.aborted) return interrupted;
      const expire = () => pending.get(requestId)?.finish(interrupted);
      const timeout = setTimeout(expire, RESPONSE_TIMEOUT_MS);
      try {
        return await new Promise<AgentToolResult>((finish) => {
          pending.set(requestId, { sessionId, command, finish });
          cancel.addEventListener("abort", expire);
          signal.addEventListener("abort", expire);
          void push({ requestId }).catch(expire);
        });
      } finally {
        pending.delete(requestId);
        clearTimeout(timeout);
        cancel.removeEventListener("abort", expire);
        signal.removeEventListener("abort", expire);
      }
    };
    windows.set(agentId, send);
    return () => {
      windows.delete(agentId);
    };
  });
  // Claim on the daemon so a delayed event cannot replay a command after cancellation.
  server.handle(claim, ({ requestId }, { origin }) => {
    const request = pending.get(requestId);
    if (!request || request.sessionId !== origin.sessionId) return null;
    const command = request.command;
    request.command = null;
    return command;
  });
  server.handle(reply, ({ requestId, result }, { origin }) => {
    const request = pending.get(requestId);
    if (request?.command === null && origin.sessionId === request.sessionId) {
      request.finish(
        "error" in result
          ? { isError: true, text: result.error }
          : { structuredContent: result.layout },
      );
    }
    return null;
  });

  function run(agentId: string, command: LayoutCommand, signal: AbortSignal) {
    const send = windows.get(agentId);
    if (!send)
      return {
        isError: true,
        text: "No window connected. The user can run ‘Allow this agent to arrange this window’ in the Command Center.",
      };
    return send(command, signal);
  }

  return { run, dispose: () => windows.clear() };
}
