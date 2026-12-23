// Batch render: one room, many views. Pick what to vary, see the exact total in credits and USD,
// set a cap, then one press runs them one after another. Nothing is spent before "Run batch".

import { useEffect, useMemo, useState } from "react";
import { useApp, setState } from "../store";
import { listSceneNames, runBatch } from "../actions";
import { fileToImage, toDataUrl } from "../core/images";
import type { ImageData64 } from "../core/types";
import { toast } from "../toasts";
import { Sheet } from "./Sheet";
import { Icon } from "./Icon";
import { overCap, planBatch, MAX_BATCH_JOBS } from "../core/batch";
import type { BatchMode } from "../core/batch";
import { INTERIOR_SKY, LIGHTING } from "../core/prompt";
import { KIE_MODELS, resolutionFor } from "../core/providers/kie-models";
import { usd } from "../lib/cost";

const MODES: { id: BatchMode; label: string; sub: string }[] = [
  { id: "photos", label: "My pictures", sub: "Upload several pictures of the same room, tick the ones to render, same look" },
  { id: "scenes", label: "Many views", sub: "Every SketchUp scene you tick, same look" },
  { id: "looks", label: "Many lights", sub: "This view in several times of day" },
  { id: "models", label: "Many models", sub: "This view on several models, to compare" },
];

export function BatchSheet() {
  const open = useApp((s) => s.batchOpen);
  const s = useApp((x) => x.settings);
  const host = useApp((x) => x.host);
  const preset = useApp((x) => x.preset);
  const hasView = useApp((x) => Boolean(x.capture));
  const [mode, setMode] = useState<BatchMode>("photos");
  const [pics, setPics] = useState<{ name: string; img: ImageData64 }[]>([]);
  const [pickedPics, setPickedPics] = useState<number[]>([]);
  const addFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (!list.length) return void toast("Drop pictures (png, jpg or webp).", "warn");
    const room = Math.max(0, MAX_BATCH_JOBS * 2 - pics.length);
    const made: { name: string; img: ImageData64 }[] = [];
    for (const f of list.slice(0, room)) {
      try {
        made.push({ name: f.name, img: await fileToImage(f) });
      } catch {
        toast(`Could not read ${f.name}.`, "error");
      }
    }
    setPics((p) => [...p, ...made]);
    setPickedPics((p) => [...p, ...made.map((_, k) => pics.length + k)]);
  };
  const [scenes, setScenes] = useState<string[]>([]);
  const [pickedScenes, setPickedScenes] = useState<string[]>([]);
  const [lights, setLights] = useState<string[]>(["morning", "afternoon", "night"]);
  const [models, setModels] = useState<string[]>([]);
  const [cap, setCap] = useState(50);
  const inSketchUp = host.kind === "sketchup";

  useEffect(() => {
    if (!open) return;
    setMode("photos");
    void listSceneNames().then((n) => {
      setScenes(n);
      setPickedScenes([]);
    });
    setModels([s.kieModel]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const lightOptions = useMemo(
    () => LIGHTING.filter((l) => (preset.projectType === "interior" ? l.id in INTERIOR_SKY : !l.id.startsWith("interior"))).map((l) => ({ id: l.id, label: l.label })),
    [preset.projectType],
  );
  const billed = s.backend === "kie" && !s.testMode;
  const plan = planBatch({
    mode,
    scenes: pickedScenes,
    photos: pickedPics.map((i) => ({ index: i, name: pics[i]?.name ?? `Picture ${i + 1}` })),
    lightings: lightOptions.filter((l) => lights.includes(l.id)),
    models,
    currentModel: s.kieModel,
    resolution: s.kieResolution,
    imagesPerJob: s.imageCount,
    billed,
  });
  const blocked = overCap(plan, cap);
  const needsView = mode !== "scenes" && mode !== "photos" && !hasView;
  const can = plan.jobs.length > 0 && !blocked && !needsView;
  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const close = () => setState({ batchOpen: false });

  return (
    <Sheet
      open={open}
      onClose={close}
      title="Batch render"
      foot={
        <>
          <button type="button" className="btn ghost" onClick={close}>Cancel</button>
          <button type="button" className="btn primary" disabled={!can} onClick={() => void runBatch(mode, plan.jobs, billed ? cap : 0, pics.map((p) => p.img))}>
            <Icon name="aperture" /> Run batch · {plan.jobs.length} {plan.jobs.length === 1 ? "render" : "renders"}
          </button>
        </>
      }
    >
      <div className="sheet-body">
        <div className="tabs3" role="radiogroup" aria-label="What to vary" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
          {MODES.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</button>
          ))}
        </div>
        <p style={{ color: "var(--soft)", margin: "8px 0" }}>{MODES.find((m) => m.id === mode)!.sub}. The look, notes and settings on the Render tab are used for every one.</p>

        {mode === "photos" ? (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void addFiles(e.dataTransfer.files);
            }}
          >
            <label className="btn ghost" style={{ cursor: "pointer" }}>
              <Icon name="image" size={16} /> Add pictures
              <input type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} />
            </label>
            <small style={{ color: "var(--soft)", marginLeft: 8 }}>or drop them here · {pickedPics.length} of {pics.length} ticked</small>
            {pics.length ? (
              <div className="grid2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", marginTop: 10 }}>
                {pics.map((p, i) => (
                  <label key={i} className="tile" style={{ padding: 6, cursor: "pointer", outline: pickedPics.includes(i) ? "2px solid var(--accent)" : "none" }}>
                    <img src={toDataUrl(p.img)} alt={p.name} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: 8, display: "block" }} />
                    <span style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 4, fontSize: 12 }}>
                      <input type="checkbox" checked={pickedPics.includes(i)} onChange={() => setPickedPics((l) => (l.includes(i) ? l.filter((x) => x !== i) : [...l, i]))} />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
                    </span>
                  </label>
                ))}
              </div>
            ) : null}
            {pics.length ? <button type="button" className="btn ghost" style={{ marginTop: 8 }} onClick={() => { setPics([]); setPickedPics([]); }}>Clear all</button> : null}
          </div>
        ) : null}

        {mode === "scenes" ? (
          inSketchUp ? (
            scenes.length ? (
              <div className="grid2">
                {scenes.map((n) => (
                  <label key={n} className="tile" style={{ display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
                    <input type="checkbox" checked={pickedScenes.includes(n)} onChange={() => toggle(pickedScenes, setPickedScenes, n)} /> {n}
                  </label>
                ))}
              </div>
            ) : (
              <p>This model has no scenes yet. Save each camera angle as a scene in SketchUp, then open this again.</p>
            )
          ) : (
            <p>Scenes come from SketchUp. In the browser, use Many lights or Many models on the view you uploaded.</p>
          )
        ) : null}

        {mode === "looks" ? (
          <div className="grid2">
            {lightOptions.map((l) => (
              <label key={l.id} className="tile" style={{ display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
                <input type="checkbox" checked={lights.includes(l.id)} onChange={() => toggle(lights, setLights, l.id)} /> {l.label}
              </label>
            ))}
          </div>
        ) : null}

        {mode === "models" ? (
          billed ? (
            <div className="grid2">
              {KIE_MODELS.map((m) => (
                <label key={m.id} className="tile" style={{ display: "flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
                  <input type="checkbox" checked={models.includes(m.id)} onChange={() => toggle(models, setModels, m.id)} />
                  <span>{m.label}<small style={{ display: "block", color: "var(--soft)" }}>{resolutionFor(m, s.kieResolution)}</small></span>
                </label>
              ))}
            </div>
          ) : (
            <p>Comparing models needs the Kie.ai backend. Pick it in Settings.</p>
          )
        ) : null}

        {needsView ? <p style={{ color: "var(--accent-text)" }}>Add a view first: capture, paste or upload one.</p> : null}

        <div className="grid2" style={{ marginTop: 12 }}>
          <div className="tile">
            <div className="k">Total cost</div>
            <div className="v num">{!billed ? (s.testMode ? "Test mode" : "Free") : plan.totalCredits === null ? "Price on kie.ai" : `${plan.totalCredits} credits`}</div>
            <small style={{ color: "var(--soft)" }}>
              {billed && plan.totalCredits !== null ? `about ${usd(plan.totalCredits)} · ${s.imageCount} image${s.imageCount > 1 ? "s" : ""} each · ${s.kieResolution}` : `${plan.jobs.length} renders, run one after another`}
              {plan.jobs.length >= MAX_BATCH_JOBS ? ` · limit ${MAX_BATCH_JOBS} per batch` : ""}
            </small>
          </div>
          {billed ? (
            <div className="tile">
              <label className="k" htmlFor="batch-cap">Stop above (credits)</label>
              <input id="batch-cap" className="input" type="number" min={0} step={5} value={cap} onChange={(e) => setCap(Math.max(0, Number(e.target.value) || 0))} />
              <small style={{ color: blocked ? "var(--accent-text)" : "var(--soft)" }}>{blocked ? `Over the cap by ${Math.round((plan.totalCredits! - cap) * 100) / 100} credits. Raise it or pick fewer.` : cap > 0 ? `Won't start above ${cap} credits (about ${usd(cap)}). 0 = no cap.` : "No cap."}</small>
            </div>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}
