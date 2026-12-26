// A free picture board in the style of PureRef: drop pictures anywhere, drag them around, scroll to
// zoom, drag the background with the right or middle button (or Space) to pan.
// Click a picture to tick or untick it; drag to move it, Shift + drag to move all the ticked ones.

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { ReactNode } from "react";
import { toDataUrl } from "../../core/images";
import type { ImageData64 } from "../../core/types";
import { Icon } from "../Icon";
import { fitTo, intersects, zoomAround } from "./layout";
import type { Box, View } from "./layout";

export interface BoardItem extends Box {
  id: string;
  name: string;
  img: ImageData64;
  lines?: ImageData64;
  on: boolean;
}

export interface BoardHandle {
  contains(cx: number, cy: number): boolean;
  toWorld(cx: number, cy: number): { x: number; y: number };
  fit(items: Box[]): void;
}

type Drag =
  | { kind: "pan"; sx: number; sy: number; view: View }
  | { kind: "move"; sx: number; sy: number; ids: string[]; start: Map<string, { x: number; y: number }>; hit: string; moved: boolean }
  | { kind: "size"; sx: number; id: string; w: number; h: number }
  | { kind: "box"; x0: number; y0: number };

interface Props {
  items: BoardItem[];
  empty: ReactNode;
  /** Label under a ticked picture's corner: its render order, or a tick. */
  badge(item: BoardItem): string;
  onChange(items: BoardItem[]): void;
  onToggle(id: string): void;
  onFiles(files: File[], at: { x: number; y: number }): void;
  /** Pictures were let go outside this board. Return true if another board took them. */
  onDropOut(ids: string[], cx: number, cy: number): boolean;
  onHover(): void;
}

export const Board = forwardRef<BoardHandle, Props>(function Board({ items, empty, badge, onChange, onToggle, onFiles, onDropOut, onHover }, ref) {
  const el = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 28, y: 28, k: 1 });
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; src: string; n: number } | null>(null);
  const [over, setOver] = useState(false);
  const [dragging, setDragging] = useState<string[]>([]);
  const drag = useRef<Drag | null>(null);
  const space = useRef(false);
  const touches = useRef(new Map<number, { x: number; y: number }>());

  const rect = () => el.current!.getBoundingClientRect();
  const local = (cx: number, cy: number) => ({ x: cx - rect().left, y: cy - rect().top });
  const toWorld = (cx: number, cy: number) => {
    const p = local(cx, cy);
    return { x: (p.x - view.x) / view.k, y: (p.y - view.y) / view.k };
  };
  const contains = (cx: number, cy: number) => {
    const r = rect();
    return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
  };
  useImperativeHandle(ref, () => ({ contains, toWorld, fit: (list) => setView(fitTo(list, rect().width, rect().height)) }));

  useEffect(() => {
    const node = el.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e.clientX, e.clientY);
      setView((v) => zoomAround(v, p.x, p.y, Math.exp(-e.deltaY * 0.0015)));
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button.bb-x")) return;
    el.current!.setPointerCapture(e.pointerId);
    el.current!.focus({ preventScroll: true });
    if (e.pointerType === "touch") touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-id]")?.dataset.id;
    const item = items.find((i) => i.id === id);
    const panning = e.button === 1 || e.button === 2 || space.current || (!item && e.pointerType === "touch");
    if (panning) drag.current = { kind: "pan", sx: e.clientX, sy: e.clientY, view };
    else if (item && (e.target as HTMLElement).classList.contains("bb-size")) drag.current = { kind: "size", sx: e.clientX, id: item.id, w: item.w, h: item.h };
    else if (item) {
      // A plain drag moves only the picture you grab. Shift + drag moves all the ticked ones.
      const ids = e.shiftKey && item.on ? items.filter((i) => i.on).map((i) => i.id) : [item.id];
      const start = new Map(items.filter((i) => ids.includes(i.id)).map((i) => [i.id, { x: i.x, y: i.y }]));
      drag.current = { kind: "move", sx: e.clientX, sy: e.clientY, ids, start, hit: item.id, moved: false };
    } else {
      const p = toWorld(e.clientX, e.clientY);
      drag.current = { kind: "box", x0: p.x, y0: p.y };
    }
  };

  const move = (e: React.PointerEvent) => {
    // Two fingers: pinch to zoom.
    if (touches.current.has(e.pointerId) && touches.current.size === 2) {
      const before = [...touches.current.values()];
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const after = [...touches.current.values()];
      const dist = (p: { x: number; y: number }[]) => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      const mid = local((after[0].x + after[1].x) / 2, (after[0].y + after[1].y) / 2);
      drag.current = null;
      if (dist(before) > 0) setView((v) => zoomAround(v, mid.x, mid.y, dist(after) / dist(before)));
      return;
    }
    const d = drag.current;
    if (!d) return;
    if (d.kind === "pan") setView({ ...d.view, x: d.view.x + e.clientX - d.sx, y: d.view.y + e.clientY - d.sy });
    else if (d.kind === "size") {
      const w = Math.max(60, d.w + (e.clientX - d.sx) / view.k);
      onChange(items.map((i) => (i.id === d.id ? { ...i, w, h: (w / d.w) * d.h } : i)));
    } else if (d.kind === "box") {
      const p = toWorld(e.clientX, e.clientY);
      setMarquee({ x: Math.min(d.x0, p.x), y: Math.min(d.y0, p.y), w: Math.abs(p.x - d.x0), h: Math.abs(p.y - d.y0) });
    } else {
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
      d.moved = true;
      if (!dragging.length) setDragging(d.ids);
      const out = !contains(e.clientX, e.clientY);
      setGhost(out ? { x: e.clientX, y: e.clientY, src: toDataUrl(items.find((i) => i.id === d.hit)!.img), n: d.ids.length } : null);
      const dx = (e.clientX - d.sx) / view.k;
      const dy = (e.clientY - d.sy) / view.k;
      const next = items.map((i) => (d.start.has(i.id) ? { ...i, x: d.start.get(i.id)!.x + dx, y: d.start.get(i.id)!.y + dy } : i));
      onChange(next);
    }
  };

  const up = (e: React.PointerEvent) => {
    touches.current.delete(e.pointerId);
    const d = drag.current;
    drag.current = null;
    setGhost(null);
    setDragging([]);
    if (!d) return;
    if (d.kind === "box") {
      // A dragged box ticks what it touches and unticks the rest. A plain click does nothing.
      if (marquee && marquee.w + marquee.h > 8) onChange(items.map((i) => ({ ...i, on: intersects(i, marquee) })));
      setMarquee(null);
    } else if (d.kind === "move") {
      if (!d.moved) return onToggle(d.hit);
      if (!contains(e.clientX, e.clientY) && !onDropOut(d.ids, e.clientX, e.clientY)) {
        // Let go outside both boards: put them back.
        onChange(items.map((i) => (d.start.has(i.id) ? { ...i, ...d.start.get(i.id)! } : i)));
      }
    }
  };

  return (
    <div
      ref={el}
      className={`bb${over ? " over" : ""}`}
      tabIndex={0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerEnter={onHover}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.code === "Space") {
          e.preventDefault();
          space.current = true;
        } else if (e.key.toLowerCase() === "f") setView(fitTo(items, rect().width, rect().height));
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
          e.preventDefault();
          onChange(items.map((i) => ({ ...i, on: true })));
        }
      }}
      onKeyUp={(e) => {
        if (e.code === "Space") space.current = false;
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFiles(Array.from(e.dataTransfer.files), toWorld(e.clientX, e.clientY));
      }}
    >
      {items.length ? null : <div className="bb-empty">{empty}</div>}
      <div className="bb-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {items.map((i) => (
          <div key={i.id} data-id={i.id} className={`bb-item${i.on ? " on" : ""}${dragging.includes(i.id) ? " lift" : ""}`} style={{ left: i.x, top: i.y, width: i.w, height: i.h, ["--z" as string]: 1 / view.k }}>
            <img src={toDataUrl(i.img)} alt={i.name} draggable={false} />
            <span className="bb-badge">{i.on ? badge(i) : ""}</span>
            <button type="button" className="bb-x" aria-label="Remove from board" title="Remove from board" onClick={() => onChange(items.filter((x) => x.id !== i.id))}>
              <Icon name="close" size={14} />
            </button>
            <span className="bb-name" data-no-translate>{i.name}</span>
            <span className="bb-size" />
          </div>
        ))}
        {marquee ? <div className="bb-box" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} /> : null}
      </div>
      {ghost ? (
        <div className="bb-ghost" style={{ left: ghost.x, top: ghost.y }}>
          <img src={ghost.src} alt="" />
          {ghost.n > 1 ? <b>{ghost.n}</b> : null}
        </div>
      ) : null}
    </div>
  );
});
