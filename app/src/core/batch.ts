// Batch render planning: one room, many views. Pure functions (no store, no network),
// so the sheet can show the exact total before anything is spent.

import { creditsFor, findKieModel } from "./providers/kie-models";
import type { KieResolution } from "./providers/kie-models";

/** photos = pictures of the room the user uploaded, same look. scenes = every picked SketchUp scene, same look. looks = same view, several lights. models = same view, several models. */
export type BatchMode = "photos" | "scenes" | "looks" | "models";

export interface BatchJob {
  label: string;
  scene?: string;
  /** Index of an uploaded picture. */
  photo?: number;
  lighting?: string;
  model?: string;
  /** Credits for this job (all its images), or null when the price isn't published. */
  credits: number | null;
}

export interface BatchPlan {
  jobs: BatchJob[];
  /** Sum of all jobs, or null if any job has no published price. */
  totalCredits: number | null;
}

export interface BatchInput {
  mode: BatchMode;
  scenes: string[];
  /** The uploaded pictures that are ticked. */
  photos?: { index: number; name: string }[];
  lightings: { id: string; label: string }[];
  models: string[];
  currentModel: string;
  resolution: KieResolution;
  imagesPerJob: number;
  /** false for Test mode, Prompt Copy and other backends that don't bill Kie credits. */
  billed: boolean;
}

export const MAX_BATCH_JOBS = 24;

export function planBatch(i: BatchInput): BatchPlan {
  const n = Math.max(1, Math.min(4, Math.floor(i.imagesPerJob) || 1));
  const price = (model: string): number | null => {
    if (!i.billed) return 0;
    const per = creditsFor(findKieModel(model), i.resolution);
    return per === null ? null : Math.round(per * n * 100) / 100;
  };
  let jobs: BatchJob[] = [];
  if (i.mode === "photos") jobs = (i.photos ?? []).map((p) => ({ label: p.name, photo: p.index, credits: price(i.currentModel) }));
  else if (i.mode === "scenes") jobs = i.scenes.map((s) => ({ label: s, scene: s, credits: price(i.currentModel) }));
  else if (i.mode === "looks") jobs = i.lightings.map((l) => ({ label: l.label, lighting: l.id, credits: price(i.currentModel) }));
  else jobs = i.models.map((m) => ({ label: findKieModel(m).label, model: m, credits: price(m) }));
  jobs = jobs.slice(0, MAX_BATCH_JOBS);
  const total = jobs.some((j) => j.credits === null) ? null : Math.round(jobs.reduce((a, j) => a + (j.credits ?? 0), 0) * 100) / 100;
  return { jobs, totalCredits: total };
}

/** True when the total is above the cap. A cap of 0 or less means no cap; an unknown price is never blocked silently. */
export function overCap(plan: BatchPlan, cap: number): boolean {
  return cap > 0 && plan.totalCredits !== null && plan.totalCredits > cap;
}
