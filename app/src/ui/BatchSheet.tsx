// Batch render screen: a board of references and a board of views of the same room.
// Every ticked view (× light × model) is one render. Nothing is spent before "Render".

import { useEffect, useMemo, useRef, useState } from "react";
import { useApp, setState } from "../store";
import { captureScenePicture, listSceneNames, runBatch } from "../actions";
import { fileToImage, imageSize } from "../core/images";
import type { ImageData64 } from "../core/types";
import { toast } from "../toasts";
import { Icon } from "./Icon";
import { Board } from "./batch/Board";
import type { BoardHandle, BoardItem } from "./batch/Board";
import { arrange, bounds, ITEM_H } from "./batch/layout";
import { overCap, planBatch, MAX_BATCH_JOBS, MAX_STYLE_REFS } from "../core/batch";
import { INTERIOR_SKY, LIGHTING } from "../core/prompt";
import { KIE_MODELS, findKieModel } from "../core/providers/kie-models";
import { usd } from "../lib/cost";

type Side = "refs" | "views";
type Boards = Record<Side, BoardItem[]>;

let serial = 0;

export function BatchSheet() {
  const open = useApp((s) => s.batchOpen);
  const s = useApp((x) => x.settings);
  const host = useApp((x) => x.host);
  const preset = useApp((x) => x.preset);
  const capture = useApp((x) => x.capture);
  const captureName = useApp((x) => x.captureName);
  const [boards, setBoards] = useState<Boards>({ refs: [], views: [] });
  const [lights, setLights] = useState<string[]>([]);
  const [models, setModels] = useState<string[]>([]);
  const [match, setMatch] = useState(true);
  const [cap, setCap] = useState(50);
  const [scenes, setScenes] = useState<string[]>([]);
  const [menu, setMenu] = useState<null | "scenes" | "models">(null);
  const [busyScenes, setBusyScenes] = useState(false);
  const [split, setSplit] = useState(32);
  const refsBoard = useRef<BoardHandle>(null);
  const viewsBoard = useRef<BoardHandle>(null);
  const handle = (side: Side) => (side === "refs" ? refsBoard : viewsBoard);
  const hovered = useRef<Side>("views");
  const wrap = useRef<HTMLDivElement>(null);
  // Read inside async work, where the state captured at call time would be stale.
  const latest = useRef(boards);
  latest.current = boards;

  const set = (side: Side, items: BoardItem[]) => setBoards((b) => ({ ...b, [side]: items }));

  /** Keeps the reference board within the number of pictures that are sent. */
  const limitRefs = (items: BoardItem[]) => {
    let n = 0;
    return items.map((i) => (i.on && ++n > MAX_STYLE_REFS ? { ...i, on: false } : i));
  };

  /** Adds pictures at a point, or in rows under what is already there, then shows everything. */
  const add = async (side: Side, list: { name: string; img: ImageData64; lines?: ImageData64 }[], at?: { x: number; y: number }) => {
    const made: BoardItem[] = [];
    for (const p of list) {
      const size = await imageSize(p.img);
      made.push({ ...p, id: `b${++serial}`, on: true, x: 0, y: 0, w: (size.width / size.height) * ITEM_H, h: ITEM_H });
    }
    if (!made.length) return;
    const have = latest.current[side];
    const b = bounds(have);
    const placed = arrange(made, side === "refs" ? 420 : 900, at?.x ?? b?.x ?? 0, at?.y ?? (b ? b.y + b.h + 16 : 0));
    let next = [...have, ...placed];
    if (side === "refs") {
      next = limitRefs(next);
      if (next.filter((i) => !i.on).length > have.filter((i) => !i.on).length) toast(`Up to ${MAX_STYLE_REFS} references are sent. The others stay on the board, unticked.`, "info");
    }
    latest.current = { ...latest.current, [side]: next };
    set(side, next);
    if (!at) handle(side).current?.fit(next);
  };

  const addFiles = async (side: Side, files: File[], at?: { x: number; y: number }) => {
    const pics = files.filter((f) => f.type.startsWith("image/"));
    if (!pics.length) return void toast("Drop pictures (png, jpg or webp).", "warn");
    const read: { name: string; img: ImageData64 }[] = [];
    for (const f of pics.slice(0, 40)) {
      try {
        read.push({ name: f.name.replace(/\.[a-z0-9]+$/i, ""), img: await fileToImage(f) });
      } catch {
        toast(`Could not read ${f.name}.`, "error");
      }
    }
    await add(side, read, at);
  };

  const addScenes = async (names: string[]) => {
    setMenu(null);
    setBusyScenes(true);
    for (const name of names) {
      const pic = await captureScenePicture(name);
      if (pic) await add("views", [{ name, ...pic }]);
    }
    setBusyScenes(false);
  };

  useEffect(() => {
    if (!open) return;
    void listSceneNames().then(setScenes);
    setMenu(null);
    // Start with the view already on the Render tab, so the board is never a blank page for no reason.
    if (!latest.current.views.length && capture) void add("views", [{ name: captureName || "Current view", img: capture.view, lines: capture.lines }]);
    else setTimeout(() => (["refs", "views"] as Side[]).forEach((k) => handle(k).current?.fit(latest.current[k])), 0);
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (!files.length) return;
      e.preventDefault();
      void addFiles(hovered.current, files);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setState({ batchOpen: false });
      if (e.key === "Delete" || e.key === "Backspace") {
        // Removes only the picture under the mouse, never everything that is ticked.
        const id = wrap.current?.querySelector<HTMLElement>(".bb-item:hover")?.dataset.id;
        if (id) setBoards((b) => ({ refs: b.refs.filter((i) => i.id !== id), views: b.views.filter((i) => i.id !== id) }));
      }
    };
    document.addEventListener("paste", paste);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("paste", paste);
      window.removeEventListener("keydown", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  /** Pictures dragged from one board and let go on the other move across. */
  const dropOut = (from: Side, ids: string[], cx: number, cy: number) => {
    const to: Side = from === "refs" ? "views" : "refs";
    const target = handle(to).current;
    if (!target?.contains(cx, cy)) return false;
    const at = target.toWorld(cx, cy);
    setBoards((b) => {
      const moving = arrange(b[from].filter((i) => ids.includes(i.id)), 600, at.x, at.y);
      const next = [...b[to], ...moving.map((i) => ({ ...i, on: true }))];
      return { ...b, [from]: b[from].filter((i) => !ids.includes(i.id)), [to]: to === "refs" ? limitRefs(next) : next } as Boards;
    });
    return true;
  };

  const lightOptions = useMemo(
    () => LIGHTING.filter((l) => (preset.projectType === "interior" ? l.id in INTERIOR_SKY : !l.id.startsWith("interior"))).map((l) => ({ id: l.id, label: l.label })),
    [preset.projectType],
  );
  if (!open) return null;

  const billed = s.backend === "kie" && !s.testMode;
  const ticked = boards.views.filter((i) => i.on);
  const refs = boards.refs.filter((i) => i.on);
  const plan = planBatch({
    pictures: ticked,
    lights: lightOptions.filter((l) => lights.includes(l.id)),
    models: billed ? models : [],
    currentModel: s.kieModel,
    resolution: s.kieResolution,
    imagesPerJob: s.imageCount,
    refs: 1 + refs.length + (match && ticked.length > 1 ? 1 : 0),
    billed,
  });
  const blocked = billed && overCap(plan.totalCredits, cap);
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const lightCount = Math.max(1, lightOptions.filter((l) => lights.includes(l.id)).length);
  const modelCount = billed ? Math.max(1, models.length) : 1;
  const sum = [`${ticked.length} view${ticked.length === 1 ? "" : "s"}`, lightCount > 1 ? `${lightCount} lights` : "", modelCount > 1 ? `${modelCount} models` : ""].filter(Boolean).join(" × ");

  const head = (side: Side, title: string, hint: string, extra?: React.ReactNode) => (
    <header className="bb-head">
      <div className="bb-title">
        <b>{title}</b>
        <small>{hint}</small>
      </div>
      {extra}
      <label className="btn ghost sm">
        <Icon name="image" size={15} /> Add
        <input type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) void addFiles(side, Array.from(e.target.files)); e.target.value = ""; }} />
      </label>
      <button type="button" className="btn ghost sm" disabled={!boards[side].length} onClick={() => { const next = arrange(boards[side], side === "refs" ? 420 : 900); set(side, next); handle(side).current?.fit(next); }}>Tidy</button>
    </header>
  );

  return (
    <div className="bb-screen" role="dialog" aria-modal="true" aria-label="Batch render" ref={wrap} onDragOver={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}>
      <div className="bb-top">
        <h2>Batch render</h2>
        <span data-no-translate>{preset.name}</span>
        <small>Drag to move · click to tick · Shift + drag moves ticked · scroll to zoom · right-drag to pan · F to fit</small>
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => setState({ batchOpen: false })}><Icon name="close" /></button>
      </div>

      <div className="bb-panes" style={{ ["--split" as string]: `${split}%` }}>
        <section className="bb-pane">
          {head("refs", "References", `Style only · ${refs.length} of ${MAX_STYLE_REFS} used`)}
          <Board
            ref={refsBoard}
            items={boards.refs}
            empty={<><Icon name="image" size={28} /><b>Drop reference pictures here</b><span>Mood, materials, colours. Optional.</span></>}
            badge={() => "✓"}
            onChange={(items) => set("refs", limitRefs(items))}
            onToggle={(id) => {
              const item = boards.refs.find((i) => i.id === id)!;
              if (!item.on && refs.length >= MAX_STYLE_REFS) return void toast(`Untick one first: up to ${MAX_STYLE_REFS} references.`, "info");
              set("refs", boards.refs.map((i) => (i.id === id ? { ...i, on: !i.on } : i)));
            }}
            onFiles={(f, at) => void addFiles("refs", f, at)}
            onDropOut={(ids, cx, cy) => dropOut("refs", ids, cx, cy)}
            onHover={() => (hovered.current = "refs")}
          />
        </section>

        <div
          className="bb-split"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const r = e.currentTarget.parentElement!.getBoundingClientRect();
            setSplit(Math.max(18, Math.min(60, ((e.clientX - r.left) / r.width) * 100)));
          }}
        />

        <section className="bb-pane">
          {head(
            "views",
            "Views to render",
            "Same room, different angles",
            <>
              {capture && !boards.views.some((i) => i.img.data === capture.view.data) ? (
                <button type="button" className="btn ghost sm" onClick={() => void add("views", [{ name: captureName || "Current view", img: capture.view, lines: capture.lines }])}>Current view</button>
              ) : null}
              {host.kind === "sketchup" ? (
                <div className="bb-menu">
                  <button type="button" className="btn ghost sm" disabled={busyScenes || !scenes.length} title={scenes.length ? "" : "Save camera angles as scenes in SketchUp first"} onClick={() => setMenu(menu === "scenes" ? null : "scenes")}>{busyScenes ? "Capturing…" : "SketchUp scenes"}</button>
                  {menu === "scenes" ? (
                    <div className="bb-pop down">
                      <button type="button" className="btn primary sm" onClick={() => void addScenes(scenes)}>Add all {scenes.length}</button>
                      {scenes.map((n) => <button key={n} type="button" className="btn ghost sm" data-no-translate onClick={() => void addScenes([n])}>{n}</button>)}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>,
          )}
          <Board
            ref={viewsBoard}
            items={boards.views}
            empty={<><Icon name="image" size={28} /><b>Drop views of your room here</b><span>Or paste with Ctrl V. Each ticked picture becomes a render.</span></>}
            badge={(i) => String(ticked.findIndex((t) => t.id === i.id) + 1)}
            onChange={(items) => set("views", items)}
            onToggle={(id) => set("views", boards.views.map((i) => (i.id === id ? { ...i, on: !i.on } : i)))}
            onFiles={(f, at) => void addFiles("views", f, at)}
            onDropOut={(ids, cx, cy) => dropOut("views", ids, cx, cy)}
            onHover={() => (hovered.current = "views")}
          />
        </section>
      </div>

      <footer className="bb-foot">
        <div className="bb-group">
          <small>Lights</small>
          <div className="bb-chips">
            <button type="button" className={`bb-chip${lights.length ? "" : " on"}`} onClick={() => setLights([])}>As set</button>
            {lightOptions.map((l) => <button key={l.id} type="button" className={`bb-chip${lights.includes(l.id) ? " on" : ""}`} aria-pressed={lights.includes(l.id)} onClick={() => setLights(toggle(lights, l.id))}>{l.label}</button>)}
          </div>
        </div>
        <div className="bb-row">
          {billed ? (
            <div className="bb-menu">
              <button type="button" className="btn ghost sm" onClick={() => setMenu(menu === "models" ? null : "models")}>
                <span data-no-translate>{models.length > 1 ? `${models.length} models` : findKieModel(models[0] ?? s.kieModel).label}</span> · {s.kieResolution}
              </button>
              {menu === "models" ? (
                <div className="bb-pop">
                  {KIE_MODELS.map((m) => (
                    <label key={m.id}><input type="checkbox" checked={models.length ? models.includes(m.id) : m.id === s.kieModel} onChange={() => setModels(toggle(models.length ? models : [s.kieModel], m.id))} /> <span data-no-translate>{m.label}</span></label>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <label className="bb-check" title="Later views copy materials and furniture from the first render">
            <input type="checkbox" checked={match} onChange={(e) => setMatch(e.target.checked)} /> Match all views to the first
          </label>
          {billed ? (
            <label className="bb-check">Stop above <input className="input bb-cap" type="number" min={0} step={5} value={cap} onChange={(e) => setCap(Math.max(0, Number(e.target.value) || 0))} /> credits</label>
          ) : null}
          <div className="bb-total">
            <b className="num">{!billed ? (s.testMode ? "Test mode" : "Free") : plan.totalCredits === null ? "Price on kie.ai" : `${plan.totalCredits} credits · about ${usd(plan.totalCredits)}`}</b>
            <small>{blocked ? "Over your cap. Untick some or raise it." : plan.dropped ? `Limit ${MAX_BATCH_JOBS}: ${plan.dropped} left out` : sum}</small>
          </div>
          <button
            type="button"
            className="cta bb-go"
            disabled={!plan.jobs.length || blocked || busyScenes}
            onClick={() => void runBatch({ jobs: plan.jobs, capCredits: billed ? cap : 0, pictures: new Map(ticked.map((i) => [i.id, { img: i.img, lines: i.lines }])), refs: refs.map((i) => i.img), match })}
          >
            <Icon name="aperture" size={18} /> Render {plan.jobs.length}
          </button>
        </div>
      </footer>
    </div>
  );
}
