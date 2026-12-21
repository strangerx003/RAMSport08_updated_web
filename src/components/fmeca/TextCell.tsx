"use client";

import { useRef, useEffect, type ReactNode } from "react";

/** Editable text cell. With wrap text on it becomes a self-sizing textarea,
 *  so long descriptions use a second (or third) line instead of being clipped.
 *  The height is measured from scrollHeight and refreshed whenever the column
 *  width changes, so resizing a column reflows wrapped text without cutting it. */
function TextCell({ value, wrap, onCommit }: { value: string; wrap: boolean; onCommit: (next: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!wrap) return;
    const element = ref.current;
    if (!element) return;
    const resize = () => {
      element.style.setProperty("height", "auto", "important");
      const borders = element.offsetHeight - element.clientHeight;
      element.style.setProperty("height", `${element.scrollHeight + Math.max(0, borders)}px`, "important");
    };
    resize();
    const cell = element.parentElement;
    if (!cell || typeof ResizeObserver === "undefined") return;
    let lastWidth = cell.getBoundingClientRect().width;
    const observer = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect.width ?? lastWidth;
      if (Math.abs(width - lastWidth) < 0.5) return;
      lastWidth = width;
      resize();
    });
    observer.observe(cell);
    return () => observer.disconnect();
  }, [value, wrap]);
  if (!wrap) return <input value={value} title={value} onChange={(event) => onCommit(event.target.value)} />;
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      title={value}
      spellCheck={false}
      onChange={(event) => onCommit(event.target.value)}
      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }}
    />
  );
}

export default TextCell;