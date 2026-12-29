import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { HEADER_INNER_HEIGHT } from "@/constants/layout";
import { useStableEvent } from "@/hooks/use-stable-event";
import { hasFocusManagingOverlay, useOverlayKeyHandler } from "@/keyboard";
import { PaneFind, type PaneFindHandle } from "@/pane-find";
import type { DesktopMenuBridge } from "../host";

type Find = NonNullable<DesktopMenuBridge["findInPage"]>;
type Result = "idle" | "searching" | "failed" | NonNullable<Awaited<ReturnType<Find>>>;
const WIDGET_STYLE = { maxWidth: "100%", pointerEvents: "auto" } as const;

export function PageFindWidget({
  field,
  layer,
  opener,
  find,
  dismiss,
}: {
  field: RefObject<PaneFindHandle | null>;
  layer: number;
  opener: HTMLElement;
  find: Find;
  dismiss(): void;
}) {
  const { t } = useTranslation();
  const widget = useRef<HTMLDivElement>(null);
  const frame = useRef(opener instanceof HTMLIFrameElement ? opener : null);
  const pending = useRef(false);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<Result>("idle");
  const clear = useCallback(() => {
    void find({ query: "", forward: true, restart: true }).catch((error: unknown) => {
      console.warn("[PageFind] Failed to clear search highlights", error);
    });
  }, [find]);
  const cancel = useCallback(() => {
    pending.current = false;
    dismiss();
  }, [dismiss]);
  const close = useCallback(() => {
    cancel();
    opener.focus({ preventScroll: true });
  }, [cancel, opener]);
  useOverlayKeyHandler({
    active: result === "searching",
    layer,
    keys: ["Escape"],
    onKeyDown(event) {
      if (event.key !== "Escape") return false;
      event.preventDefault();
      close();
      return true;
    },
  });
  useEffect(() => {
    function leave(event: Event) {
      if (event.type === "focusin" && pending.current && event.target instanceof HTMLIFrameElement)
        return;
      if (event.target instanceof Node && !widget.current?.contains(event.target)) cancel();
    }
    document.addEventListener("pointerdown", leave, true);
    document.addEventListener("focusin", leave, true);
    return () => {
      pending.current = false;
      document.removeEventListener("pointerdown", leave, true);
      document.removeEventListener("focusin", leave, true);
      clear();
    };
  }, [clear, cancel]);
  const change = useStableEvent((text: string) => {
    if (result !== "idle") clear();
    setQuery(text);
    setResult("idle");
  });
  // Chromium searches form fields too, and moves focus to the result. Submit on Enter so
  // continuous typing never goes into the preview. Resume in the frame of the last match.
  const step = useStableEvent(async (forward: boolean) => {
    const node = widget.current;
    if (!node || pending.current || !query) return;
    pending.current = true;
    const location = window.location.href;
    const excluded = node.querySelectorAll<HTMLElement>('input, [role="status"]');
    excluded.forEach((element) => {
      element.inert = true;
    });
    frame.current?.focus({ preventScroll: true });
    setResult("searching");
    const reply = await find({ query, forward, restart: typeof result === "string" }).catch(
      () => "failed" as const,
    );
    excluded.forEach((element) => {
      element.inert = false;
    });
    if (!pending.current || !node.isConnected) return;
    pending.current = false;
    if (location !== window.location.href || !opener.isConnected || hasFocusManagingOverlay()) {
      cancel();
      return;
    }
    if (reply === null) {
      close();
      return;
    }
    frame.current =
      document.activeElement instanceof HTMLIFrameElement ? document.activeElement : null;
    setResult(reply);
    field.current?.focus();
  });
  const next = useCallback(() => void step(true), [step]);
  const previous = useCallback(() => void step(false), [step]);
  let status = "";
  if (result === "searching") status = t("paneFind.searching");
  else if (result === "failed") status = t("paneFind.failed");
  else if (result === "idle") status = query ? "↵" : "";
  else status = result.total ? t("paneFind.position", result) : t("paneFind.noMatches");
  return (
    <View pointerEvents="box-none" style={[styles.overlay, { zIndex: layer }]}>
      <div ref={widget} style={WIDGET_STYLE}>
        <PaneFind
          ref={field}
          query={query}
          status={status}
          canNavigate={query.length > 0 && result !== "searching"}
          onQueryChange={change}
          onNext={next}
          onPrevious={previous}
          onClose={close}
        />
      </div>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  overlay: {
    position: "absolute",
    top: HEADER_INNER_HEIGHT + theme.spacing[2],
    left: theme.spacing[2],
    right: theme.spacing[2],
    alignItems: "flex-end",
  },
}));
