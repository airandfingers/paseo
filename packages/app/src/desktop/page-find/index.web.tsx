import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getIsElectron } from "@/constants/platform";
import { getOverlayRoot, useGlobalOverlayLayer } from "@/lib/overlay-root";
import { useStableEvent } from "@/hooks/use-stable-event";
import { hasFocusManagingOverlay } from "@/keyboard";
import type { PaneFindHandle } from "@/pane-find";
import { requestPaneFind } from "@/pane-find/shortcut.web";
import { listenToDesktopEvent } from "../electron/events";
import { getDesktopHost } from "../host";
import { PageFindWidget } from "./widget.web";

export function DesktopPageFind() {
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const field = useRef<PaneFindHandle>(null);
  const layer = useGlobalOverlayLayer("floating", opener !== null);
  const find = getDesktopHost()?.menu?.findInPage;
  const dismiss = useCallback(() => setOpener(null), []);
  const open = useStableEvent(() => {
    if (hasFocusManagingOverlay()) return;
    const active = document.activeElement;
    if (!active?.matches("iframe, webview") && requestPaneFind()) {
      dismiss();
      return;
    }
    if (opener) {
      field.current?.focus();
      return;
    }
    setOpener(active instanceof HTMLElement ? active : document.body);
  });
  useEffect(() => {
    if (!getIsElectron() || !find) return;
    const listener = listenToDesktopEvent("find", open);
    return () => {
      void listener.then((unsubscribe) => unsubscribe());
    };
  }, [find, open]);

  if (!opener || !find) return null;
  return createPortal(
    <PageFindWidget field={field} layer={layer} opener={opener} find={find} dismiss={dismiss} />,
    getOverlayRoot(),
  );
}
