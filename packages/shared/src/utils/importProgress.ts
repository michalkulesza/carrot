import type { ImportJob, ImportProgressStep } from "../types";

export const IMPORT_PROGRESS_REACH_MS = 400;
export const IMPORT_PROGRESS_CREEP_MS = 10_000;

const CREEP_FRACTION = 0.9;
const LAST_STEP_CREEP_CAP = 0.95;

export interface ImportProgress {
  step: ImportProgressStep;
  index: number;
  count: number;
  reached: number;
  creepTarget: number;
}

export const getImportProgress = (
  job: Pick<ImportJob, "progress_step" | "progress_step_index" | "progress_step_count">,
): ImportProgress | null => {
  const { progress_step: step, progress_step_index: index, progress_step_count: count } = job;
  if (!step || index == null || count == null) return null;
  if (count < 1 || index < 1 || index > count) return null;

  const reached = index / count;
  const creepTarget = index === count ? LAST_STEP_CREEP_CAP : reached + CREEP_FRACTION / count;

  return { step, index, count, reached, creepTarget };
};
