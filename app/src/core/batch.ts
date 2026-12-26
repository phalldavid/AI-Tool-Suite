// Batch render planning: every ticked picture × every ticked light × every ticked model.
// Pure functions (no store, no network), so the screen shows the exact total before anything is spent.

import { creditsFor, findKieModel } from "./providers/kie-models";
import type { KieResolution } from "./providers/kie-models";

export interface BatchJob {
  label: string;
  /** Id of the picture on the batch board. */
  pic: string;
  /** Light id, or undefined to use the light set on the Render tab. */
  lighting?: string;
  lightLabel?: string;
  model: string;
  /** Jobs with the same group share light and model, so later ones can match the first. */
  group: string;
  /** Credits for this job (all its images), or null when the price isn't published. */
  credits: number | null;
}

export interface BatchPlan {
  jobs: BatchJob[];
  /** How many renders were left out because of the limit. */
  dropped: number;
  /** Sum of all jobs, or null if any job has no published price. */
  totalCredits: number | null;
}

export interface BatchInput {
  pictures: { id: string; name: string }[];
  lights: { id: string; label: string }[];
  models: string[];
  currentModel: string;
  resolution: KieResolution;
  imagesPerJob: number;
  /** Images sent with each render, for models billed by tokens. */
  refs?: number;
  /** false for Test mode and backends that don't bill Kie credits. */
  billed: boolean;
}

export const MAX_BATCH_JOBS = 24;
export const MAX_STYLE_REFS = 3;

export function planBatch(i: BatchInput): BatchPlan {
  const n = Math.max(1, Math.min(4, Math.floor(i.imagesPerJob) || 1));
  const price = (model: string): number | null => {
    if (!i.billed) return 0;
    const per = creditsFor(findKieModel(model), i.resolution, { refs: i.refs });
    return per === null ? null : Math.round(per * n * 100) / 100;
  };
  const lights = i.lights.length ? i.lights : [undefined];
  const models = i.models.length ? i.models : [i.currentModel];
  const all: BatchJob[] = [];
  for (const light of lights)
    for (const model of models)
      for (const p of i.pictures) {
        const extra = [light?.label, models.length > 1 ? findKieModel(model).label : ""].filter(Boolean).join(" · ");
        all.push({ label: extra ? `${p.name} · ${extra}` : p.name, pic: p.id, lighting: light?.id, lightLabel: light?.label, model, group: `${light?.id ?? ""}|${model}`, credits: price(model) });
      }
  const jobs = all.slice(0, MAX_BATCH_JOBS);
  return { jobs, dropped: all.length - jobs.length, totalCredits: totalOf(jobs) };
}

export function totalOf(jobs: BatchJob[]): number | null {
  return jobs.some((j) => j.credits === null) ? null : Math.round(jobs.reduce((a, j) => a + (j.credits ?? 0), 0) * 100) / 100;
}

/** True when the total is above the cap. A cap of 0 or less means no cap. */
export function overCap(total: number | null, cap: number): boolean {
  return cap > 0 && total !== null && total > cap;
}

/**
 * Lines that tell the model what the extra images are. `first` is the 1-based number of the
 * first style picture; `anchor` is true when an earlier render of the room follows them.
 */
export function batchRefLines(first: number, styles: number, anchor: boolean): string[] {
  const out: string[] = [];
  if (styles > 0) {
    const names = Array.from({ length: styles }, (_, k) => first + k);
    out.push(`Image${styles > 1 ? "s" : ""} ${names.join(", ")} ${styles > 1 ? "are style references" : "is a style reference"} only: match mood, colour palette and material quality, but never copy geometry, layout or objects from ${styles > 1 ? "them" : "it"}.`);
  }
  if (anchor) {
    const k = first + styles;
    out.push(`Image ${k} is an earlier render of this same room from another angle: use exactly the same materials, colours, furniture and lighting mood. Take the geometry and camera only from the first image, never from image ${k}.`);
  }
  return out;
}
