import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

const id = z.string().min(1);
export const inspect = z.strictObject({
  workspaceId: id
    .optional()
    .describe("Supply a workspace ID for its tabs, or omit for the sidebar."),
});
export const reorder = z.strictObject({
  target: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("tabs"), workspaceId: id, paneId: id }),
    z.strictObject({ kind: z.literal("projects") }),
    z.strictObject({ kind: z.literal("workspaces"), projectId: id }),
    z.strictObject({ kind: z.literal("pins") }),
  ]),
  ids: z.array(id).min(1).describe("Every ID currently in this list, in the desired order."),
});

const command = z.union([inspect, reorder]);
export type LayoutCommand = z.infer<typeof command>;
const request = z.object({ requestId: id });

export const requests = defineSubscription({
  name: "layout.requests",
  permissions: ["daemon.manage"],
  input: z.strictObject({ agentId: id }),
  event: request,
});

export const claim = defineRpc({
  name: "layout.claim",
  permissions: ["daemon.manage"],
  input: request,
  output: command.nullable(),
});

export const reply = defineRpc({
  name: "layout.reply",
  permissions: ["daemon.manage"],
  input: z.object({
    requestId: id,
    result: z.union([
      z.object({ error: z.string() }),
      z.object({ layout: z.record(z.string(), z.unknown()) }),
    ]),
  }),
  output: z.null(),
});
