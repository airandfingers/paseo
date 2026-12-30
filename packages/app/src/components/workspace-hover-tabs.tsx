import { useCallback, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Text, View, type GestureResponderEvent } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { CONTROL_HEIGHTS, type ControlInteractionState } from "@/components/ui/control-geometry";
import { PressHighlight } from "@/components/ui/press-highlight";
import { usePanelInstanceAttributes } from "@/panels/panel-instance-attributes";
import { readTabTitle, subscribeTabTitles } from "@/panels/tab-title";
import type { WorkspaceRef } from "@/workspace/ref";
import { openWorkspaceTab, useRecentWorkspaceTabs } from "@/workspace/tab-history";
import type { WorkspaceTab } from "@/workspace-tabs/model";

interface WorkspaceHoverTabsProps {
  workspace: WorkspaceRef;
  close: () => void;
}

export function WorkspaceHoverTabs({ workspace, close }: WorkspaceHoverTabsProps) {
  const { t } = useTranslation();
  const tabs = useRecentWorkspaceTabs(workspace.key);
  if (!tabs.length) return null;

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        {t("workspace.hoverCard.recentTabs")}
      </Text>
      {tabs.map((tab) => (
        <TabRow key={tab.tabId} tab={tab} workspace={workspace} close={close} />
      ))}
    </View>
  );
}

function stopPropagation(event: GestureResponderEvent) {
  event.stopPropagation();
}

function TabRow({ workspace, tab, close }: WorkspaceHoverTabsProps & { tab: WorkspaceTab }) {
  const { t } = useTranslation();
  const { serverId, workspaceId } = workspace;
  const { tabId, target } = tab;
  const attributes = usePanelInstanceAttributes({ workspace, tabId });
  const readTitle = () => attributes.title ?? readTabTitle({ serverId, workspaceId, target });
  const title = useSyncExternalStore(subscribeTabTitles, readTitle, readTitle);
  const label = title || t("workspace.tabs.fallback.agent");
  const handlePress = useCallback(
    (event: GestureResponderEvent) => {
      event.stopPropagation();
      close();
      openWorkspaceTab({ serverId, workspaceId, tabId });
    },
    [close, serverId, workspaceId, tabId],
  );

  return (
    <PressHighlight
      testID={`workspace-hover-tab-${tabId}`}
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      tabIndex={0}
      style={rowStyle}
      highlightStyle={styles.highlight}
      onPressIn={stopPropagation}
      onPress={handlePress}
    >
      <Text style={styles.title} numberOfLines={1}>
        {label}
      </Text>
    </PressHighlight>
  );
}

function rowStyle({ hovered, focused }: ControlInteractionState) {
  return [styles.row, (hovered || focused) && styles.highlight];
}

const styles = StyleSheet.create((theme) => ({
  section: {
    borderTopWidth: theme.borderWidth[1],
    borderTopColor: theme.colors.border,
    paddingVertical: theme.spacing[1],
  },
  heading: {
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[1],
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
  },
  row: {
    marginHorizontal: theme.spacing[1],
    paddingHorizontal: theme.spacing[2],
    borderRadius: theme.borderRadius.md,
    minHeight: CONTROL_HEIGHTS.sm,
    justifyContent: "center",
  },
  highlight: { backgroundColor: theme.colors.surface2 },
  title: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.normal,
  },
}));
