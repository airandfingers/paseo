import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSessionStore, type WorkspaceDescriptor } from "@/stores/session-store";
import { useSidebarOrderStore } from "@/stores/sidebar-order-store";
import { useSidebarViewStore } from "@/stores/sidebar-view-store";
import { seedSessionHosts, seedSessionWorkspaces } from "@/test/seed-session";
import { createPluginSidebarOrder } from "./sidebar-order";

const sidebar = createPluginSidebarOrder("local", () => false);
const initialOrder = useSidebarOrderStore.getState();
const initialView = useSidebarViewStore.getState();

function workspace(id: string, projectId: string, pinned = false): WorkspaceDescriptor {
  return {
    id,
    name: id,
    projectId,
    projectDisplayName: projectId,
    projectRootPath: "/repo",
    workspaceDirectory: "/repo",
    projectKind: "git",
    workspaceKind: "local_checkout",
    status: "done",
    statusEnteredAt: null,
    archivingAt: null,
    createdAt: null,
    lastUserMessageAt: null,
    diffStat: null,
    scripts: [],
    pinnedAt: pinned ? "2026-01-01T00:00:00.000Z" : null,
  };
}

beforeEach(async () => {
  seedSessionHosts(["local"]);
  await vi.waitFor(() =>
    expect(useSessionStore.getState().sessions.local?.hasRestoredCachedDirectory).toBe(true),
  );
  const rows = [
    workspace("a", "one"),
    workspace("b", "one"),
    workspace("c", "two"),
    workspace("d", "two", true),
    workspace("e", "one", true),
  ];
  seedSessionWorkspaces("local", new Map(rows.map((row) => [row.id, row])));
  useSessionStore.getState().setHasHydratedWorkspaces("local", true);
  useSidebarViewStore.setState({ groupMode: "project", workspaceSort: "manual" });
  useSidebarOrderStore.setState({
    projectOrder: ["one", "foreign", "two"],
    workspaceOrderByProject: { one: ["local:a", "other:x", "local:b"] },
    pinnedWorkspaceOrder: ["local:d", "other:y", "local:e"],
  });
});
afterEach(() => {
  seedSessionHosts([]);
  useSidebarOrderStore.setState(initialOrder);
  useSidebarViewStore.setState(initialView);
});

it("arranges projects, workspaces and pins within the host's existing slots", () => {
  sidebar.reorderProjects(["two", "one"]);
  sidebar.reorderWorkspaces("one", ["b", "a"]);
  sidebar.reorderPins(["e", "d"]);
  const { projects, pinned } = sidebar.get();
  expect(projects.map((p) => p.id)).toEqual(["two", "one"]);
  expect(projects[1].workspaces.map((w) => w.id)).toEqual(["b", "a"]);
  expect(pinned.map((w) => w.id)).toEqual(["e", "d"]);
  expect(useSidebarOrderStore.getState()).toMatchObject({
    projectOrder: ["two", "foreign", "one"],
    workspaceOrderByProject: { one: ["local:b", "other:x", "local:a"] },
    pinnedWorkspaceOrder: ["local:e", "other:y", "local:d"],
  });
});

it("refuses stale, cross-project, and duplicate IDs or a sort that would hide a change", () => {
  const before = sidebar.get();
  expect(() => sidebar.reorderProjects(["one"])).toThrow(/exactly once/);
  expect(() => sidebar.reorderWorkspaces("one", ["c", "a"])).toThrow(/exactly once/);
  expect(() => sidebar.reorderPins(["d", "d"])).toThrow(/exactly once/);
  expect(sidebar.get()).toEqual(before);
  useSidebarViewStore.setState({ workspaceSort: "created" });
  expect(() => sidebar.reorderWorkspaces("one", ["b", "a"])).toThrow(/Manual/);
  useSidebarViewStore.setState({ groupMode: "status" });
  expect(() => sidebar.reorderProjects(["two", "one"])).toThrow(/Project/);
  useSessionStore.getState().setHasHydratedWorkspaces("local", false);
  expect(() => sidebar.get()).toThrow(/loading/);
});
