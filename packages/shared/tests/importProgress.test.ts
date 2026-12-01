import { describe, expect, it } from "vitest";
import { getImportProgress } from "../src/utils/importProgress";

describe("getImportProgress", () => {
  it("returns null when fields are missing", () => {
    expect(
      getImportProgress({ progress_step: null, progress_step_index: null, progress_step_count: null }),
    ).toBeNull();
  });

  it("returns null for out-of-range indexes", () => {
    expect(
      getImportProgress({ progress_step: "saving", progress_step_index: 5, progress_step_count: 4 }),
    ).toBeNull();
    expect(
      getImportProgress({ progress_step: "saving", progress_step_index: 0, progress_step_count: 4 }),
    ).toBeNull();
  });

  it("computes reached and creepTarget for a middle step", () => {
    const progress = getImportProgress({
      progress_step: "extracting",
      progress_step_index: 2,
      progress_step_count: 4,
    });

    expect(progress).toMatchObject({ step: "extracting", index: 2, count: 4, reached: 0.5 });
    expect(progress?.creepTarget).toBeCloseTo(0.725);
  });

  it("caps the creep on the last step and never reaches 1", () => {
    expect(
      getImportProgress({ progress_step: "saving", progress_step_index: 4, progress_step_count: 4 }),
    ).toMatchObject({ reached: 1, creepTarget: 0.95 });
  });

  it("keeps creepTarget below the next step", () => {
    const progress = getImportProgress({
      progress_step: "fetching",
      progress_step_index: 1,
      progress_step_count: 5,
    });

    expect(progress?.creepTarget).toBeLessThan(2 / 5);
    expect(progress?.creepTarget).toBeGreaterThan(progress?.reached ?? 1);
  });

  it("returns null for invalid counts", () => {
    expect(
      getImportProgress({ progress_step: "saving", progress_step_index: 1, progress_step_count: 0 }),
    ).toBeNull();
  });
});
