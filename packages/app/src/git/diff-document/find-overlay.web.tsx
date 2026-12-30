import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { useRetainedPanelActive } from "@/components/retained-panel";
import { useStableEvent } from "@/hooks/use-stable-event";
import { PaneFind, usePaneFindShortcut, type PaneFindHandle } from "@/pane-find";
import { useEnclosingPaneFocus } from "@/panels/pane-context";
import { findDiffMatch } from "./find";
import type { DiffDocumentModel, DiffSelection, DiffSurfaceProps } from "./types";

export type MatchPlacement = "top" | "bottom" | "unmeasured";

interface Props extends Pick<DiffSurfaceProps, "files" | "collapsedFilePaths"> {
  model: DiffDocumentModel;
  scrollRef: RefObject<HTMLDivElement | null>;
  reveal(selection: DiffSelection | null): MatchPlacement;
}

export function DiffFind({ model, files, collapsedFilePaths, scrollRef, reveal }: Props) {
  const { t } = useTranslation();
  const active = useRetainedPanelActive();
  const focus = useEnclosingPaneFocus();
  const widget = useRef<PaneFindHandle>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ query: "", index: 0, total: 0, bottom: false });
  const pending = useRef<DiffSelection | null>(null);
  const show = useCallback(() => {
    setOpen(true);
    widget.current?.focus();
    return true;
  }, []);
  usePaneFindShortcut({
    active: active && Boolean(focus?.isInteractive),
    onShortcut: show,
    capture: true,
  });

  const search = useStableEvent((query: string, index: number = 0) => {
    const { selection, total } = findDiffMatch(model, query, index);
    const placement = reveal(selection);
    pending.current = placement === "unmeasured" ? selection : null;
    setState({ query, index, total, bottom: placement === "bottom" });
  });
  const refresh = useStableEvent(() => {
    if (open && state.query) search(state.query);
  });
  useEffect(() => {
    refresh();
  }, [refresh, files, collapsedFilePaths, model.layout, model.rows.length, model.lineHeight]);
  // A jump to an unmeasured row loads the exact wrapped line and horizontal bounds.
  useEffect(() => {
    if (!pending.current) return;
    const placement = reveal(pending.current);
    if (placement === "unmeasured") return;
    pending.current = null;
    setState((current) => ({ ...current, bottom: placement === "bottom" }));
  }, [model, reveal]);
  const next = useStableEvent(() => {
    if (state.total) search(state.query, (state.index + 1) % state.total);
  });
  const previous = useStableEvent(() => {
    if (state.total) search(state.query, (state.index + state.total - 1) % state.total);
  });
  const close = useCallback(() => {
    search("");
    setOpen(false);
    scrollRef.current?.focus({ preventScroll: true });
  }, [scrollRef, search]);
  if (!open) return null;
  let status = "";
  if (state.query)
    status = state.total
      ? t("paneFind.position", { current: state.index + 1, total: state.total })
      : t("paneFind.noMatches");
  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, state.bottom ? styles.bottom : styles.top]}
    >
      <PaneFind
        ref={widget}
        query={state.query}
        status={status}
        canNavigate={state.total > 0}
        onQueryChange={search}
        onNext={next}
        onPrevious={previous}
        onClose={close}
      />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  overlay: {
    position: "absolute",
    left: theme.spacing[2],
    right: theme.spacing[2],
    alignItems: "flex-end",
    zIndex: 10,
  },
  top: { top: theme.spacing[2] },
  bottom: { bottom: theme.spacing[2] },
}));
