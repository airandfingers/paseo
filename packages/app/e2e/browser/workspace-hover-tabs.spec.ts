import { buildHostWorkspaceRoute } from "@/utils/host-routes";
import { expect, test, type Page } from "../support/fixtures";
import {
  closeWorkspaceAgentTab,
  createMockIdleAgent,
  expectWorkspaceAgentTabSelected,
  openWorkspaceWithAgents,
  selectWorkspaceAgentTab,
} from "../support/helpers/archive-tab";
import {
  blurComposerInput,
  expectComposerDraftSelection,
  expectComposerFocused,
  expectComposerText,
  fillComposerDraft,
  selectComposerDraftRange,
  visibleComposerLocator,
} from "../support/helpers/composer";
import { expectAppRoute } from "../support/helpers/route-assertions";
import { seedWorkspace, type SeededWorkspace } from "../support/helpers/seed-client";
import { getServerId } from "../support/helpers/server-id";
import {
  expectOnlyWorkspaceHoverCardFor,
  expectWorkspaceHoverCardClosed,
  movePointerAwayFromWorkspaceHoverCard,
  openWorkspaceFromSidebar,
  showWorkspaceHoverCard,
} from "../support/helpers/sidebar";
import { getVisibleWorkspaceAgentTabIds } from "../support/helpers/workspace-tabs";
import { expectSidebarWorkspaceSelected } from "../support/helpers/workspace-ui";

async function openTabs(page: Page, onCleanup: (cleanup: SeededWorkspace["cleanup"]) => void) {
  const workspace = await seedWorkspace({ repoPrefix: "hover-tabs-", title: "Release planning" });
  onCleanup(workspace.cleanup);
  const other = await seedWorkspace({ repoPrefix: "hover-other-", title: "Inbox" });
  onCleanup(other.cleanup);
  const { workspaceId, repoPath: cwd, client } = workspace;
  const notes = await createMockIdleAgent(client, { cwd, workspaceId, title: "Design notes" });
  const draft = await createMockIdleAgent(client, { cwd, workspaceId, title: "Draft release" });
  const review = await createMockIdleAgent(client, { cwd, workspaceId, title: "Review changes" });
  const inbox = await createMockIdleAgent(other.client, {
    cwd: other.repoPath,
    workspaceId: other.workspaceId,
    title: "Triage",
  });
  const tabs = [notes, draft, review];
  await openWorkspaceWithAgents(page, [inbox, ...tabs]);
  await expect
    .poll(() => getVisibleWorkspaceAgentTabIds(page))
    .toEqual(tabs.map((tab) => `workspace-tab-agent_${tab.id}`));
  return { workspace, notes, draft, review, inbox };
}

async function switchToInbox(page: Page, workspaceId: string) {
  await openWorkspaceFromSidebar(page, workspaceId);
  await movePointerAwayFromWorkspaceHoverCard(page);
  await expectWorkspaceHoverCardClosed(page);
}

test("workspace hover lists tabs by last focus and opens a background tab across workspaces", async ({
  page,
  onCleanup,
}, testInfo) => {
  const { workspace, notes, draft, review, inbox } = await openTabs(page, onCleanup);
  const { workspaceId } = workspace;
  for (const tab of [draft, review, notes]) await selectWorkspaceAgentTab(page, tab.id);
  await switchToInbox(page, inbox.workspaceId);
  await showWorkspaceHoverCard(page, workspaceId);
  await expectOnlyWorkspaceHoverCardFor(page, workspace.workspaceName);
  const card = page.getByTestId("workspace-hover-card");
  const recent = card.getByTestId(/^workspace-hover-tab-agent_/).filter({ visible: true });
  await expect(recent).toHaveText([notes.title, review.title, draft.title]);
  await expectSidebarWorkspaceSelected({
    page,
    serverId: getServerId(),
    workspaceId: inbox.workspaceId,
  });
  const row = card.getByTestId(`workspace-hover-tab-agent_${draft.id}`);
  await row.hover();
  await page.screenshot({ path: testInfo.outputPath("workspace-hover-tabs.png") });

  await row.click();
  await expectWorkspaceHoverCardClosed(page);
  await expectAppRoute(page, buildHostWorkspaceRoute(getServerId(), workspaceId));
  await expectSidebarWorkspaceSelected({ page, serverId: getServerId(), workspaceId });
  await expectWorkspaceAgentTabSelected(page, draft.id);

  await movePointerAwayFromWorkspaceHoverCard(page);
  await showWorkspaceHoverCard(page, workspaceId);
  await expect(recent).toHaveText([draft.title, notes.title, review.title]);
  await movePointerAwayFromWorkspaceHoverCard(page);
  await page.reload();
  await expectWorkspaceAgentTabSelected(page, draft.id);
  await showWorkspaceHoverCard(page, workspaceId);
  await expect(recent).toHaveText([draft.title, notes.title, review.title]);
  await card.getByTestId(`workspace-hover-tab-agent_${notes.id}`).click();
  await expectWorkspaceAgentTabSelected(page, notes.id);
  await page.getByTestId(`workspace-tab-agent_${notes.id}`).hover();
  await closeWorkspaceAgentTab(page, notes.id);
  await showWorkspaceHoverCard(page, workspaceId);
  await expect(recent).toHaveText([draft.title, review.title]);
});

async function expectLineEditing(page: Page) {
  const text = "Notes\nKeep this draft\nThanks";
  const lineStart = text.indexOf("Keep");
  const lineEnd = text.lastIndexOf("\n");
  await fillComposerDraft(page, text);
  await selectComposerDraftRange(page, lineStart + 4, lineStart + 4);
  await expectComposerFocused(page);
  const keys = await visibleComposerLocator(page).evaluateHandle((composer) => {
    const events: KeyboardEvent[] = [];
    composer.addEventListener("keydown", (event) => {
      if (event instanceof KeyboardEvent && event.key.startsWith("Arrow")) events.push(event);
    });
    return events;
  });
  for (const [direction, offset] of [
    ["Left", lineStart],
    ["Right", lineEnd],
  ] as const) {
    await page.keyboard.press(`Meta+Arrow${direction}`);
    expect(await keys.evaluate((events) => events.at(-1)?.defaultPrevented)).toBe(false);
    // Playwright only supplies native macOS caret movement on a Mac host.
    if (process.platform === "darwin") await expectComposerDraftSelection(page, offset, offset);
  }
  expect(await keys.evaluate((events) => events.map((event) => event.key))).toEqual([
    "ArrowLeft",
    "ArrowRight",
  ]);
  await expectComposerFocused(page);
  await expectComposerText(page, text);
}

test("Mac arrows distinguish visit history, composer editing, and neighboring tabs", async ({
  page,
  onCleanup,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "platform", { get: () => "MacIntel" });
  });
  const { notes, draft, review, inbox } = await openTabs(page, onCleanup);
  for (const tab of [notes, draft, notes, review]) await selectWorkspaceAgentTab(page, tab.id);
  await switchToInbox(page, inbox.workspaceId);
  await expectWorkspaceAgentTabSelected(page, inbox.id);
  for (const [key, tab] of [
    ["Left", review],
    ["Right", inbox],
    ["Left", review],
    ["Left", notes],
    ["Right", review],
  ] as const) {
    await blurComposerInput(page);
    await page.keyboard.press(`Meta+Arrow${key}`);
    await expectAppRoute(page, buildHostWorkspaceRoute(getServerId(), tab.workspaceId));
    await expectWorkspaceAgentTabSelected(page, tab.id);
  }

  await expectLineEditing(page);
  await expectWorkspaceAgentTabSelected(page, review.id);
  for (const [shortcut, tab] of [
    ["Meta+Control+ArrowLeft", notes],
    ["Meta+Control+ArrowLeft", draft],
    ["Meta+Control+ArrowLeft", notes],
    ["Meta+Control+ArrowRight", draft],
    ["Meta+Alt+ArrowRight", review],
    ["Meta+Alt+ArrowRight", notes],
    ["Meta+Alt+ArrowLeft", review],
    ["Meta+Alt+ArrowLeft", draft],
  ] as const) {
    await visibleComposerLocator(page).focus();
    await page.keyboard.press(shortcut);
    await expectWorkspaceAgentTabSelected(page, tab.id);
  }
});
