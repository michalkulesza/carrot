import { describe, expect, it } from "vitest";
import type { ImportJob, ImportJobStatus } from "../src/types";
import { applyEnqueuedJob, buildOptimisticImportJob, buildOptimisticJobId } from "../src/utils/optimisticImportJob";

const placeholderId = buildOptimisticJobId("key");

const buildJob = (id: string, status: ImportJobStatus = "pending"): ImportJob => ({
  ...buildOptimisticImportJob({ id, kind: "url", sourceUrl: "https://example.com", userId: "u", userName: null }),
  status,
});

describe("applyEnqueuedJob", () => {
  it("replaces the placeholder with the new job", () => {
    const jobs = [buildJob("other"), buildJob(placeholderId)];

    expect(applyEnqueuedJob(jobs, placeholderId, buildJob("new")).map((job) => job.id)).toEqual(["other", "new"]);
  });

  it("does not list a running job twice", () => {
    const jobs = [buildJob("same", "running")];

    expect(applyEnqueuedJob(jobs, placeholderId, buildJob("same", "running"))).toHaveLength(1);
  });

  it.each(["succeeded", "failed", "cancelled"] as const)("does not show an old %s job as new", (status) => {
    expect(applyEnqueuedJob([buildJob(placeholderId)], placeholderId, buildJob("old", status))).toEqual([]);
  });

  it("keeps a failed job that is already listed", () => {
    const failed = buildJob("failed", "failed");

    expect(applyEnqueuedJob([failed], placeholderId, failed)).toEqual([failed]);
  });
});
