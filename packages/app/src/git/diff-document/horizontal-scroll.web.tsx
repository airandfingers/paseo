import { memo, useCallback, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import type { DiffFileSection } from "./types";

export const HorizontalScroll = memo(function HorizontalScroll({
  file,
  initialOffset,
  onScroll,
  scrollers,
}: {
  file: DiffFileSection;
  initialOffset: number;
  onScroll: (path: string, offset: number) => void;
  scrollers: RefObject<Map<string, HTMLDivElement>>;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const scroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => onScroll(file.path, event.currentTarget.scrollLeft),
    [file.path, onScroll],
  );
  const rootStyle = useMemo<React.CSSProperties>(
    () => ({
      position: "absolute",
      left: 0,
      top: file.bodyTop,
      width: "100%",
      height: file.bodyHeight,
      overflowX: "auto",
      overflowY: "hidden",
      pointerEvents: "auto",
    }),
    [file.bodyHeight, file.bodyTop],
  );
  const spacerStyle = useMemo<React.CSSProperties>(
    () => ({ width: file.contentWidth, height: Math.max(1, file.bodyHeight) }),
    [file.bodyHeight, file.contentWidth],
  );
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollLeft = initialOffset;
    onScroll(file.path, element.scrollLeft);
    const mounted = scrollers.current;
    mounted.set(file.path, element);
    return () => {
      mounted.delete(file.path);
    };
  }, [file.path, initialOffset, onScroll, scrollers]);
  return (
    <div
      ref={scrollRef}
      data-testid={`diff-file-${file.fileIndex}-horizontal-scroll`}
      onScroll={scroll}
      style={rootStyle}
    >
      <div style={spacerStyle} />
    </div>
  );
});
