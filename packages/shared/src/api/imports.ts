import type {
  ImportJobEnqueue,
  ImportJobOut,
  ImportJob,
  CapturedHtmlPayload,
  ImportJobsSnapshot,
} from "../types";
import type { ApiCore } from "./core";
import { UPLOAD_TIMEOUT_MS } from "./core";
import type { LiveEvents } from "./live";

export const createImportsApi = (
  { apiFetch, throwOnError }: ApiCore,
  liveEvents: LiveEvents,
) => {
  const enqueueImportJob = async (
    data: ImportJobEnqueue,
  ): Promise<ImportJobOut> => {
    const res = await apiFetch("/api/imports/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      // Photo imports carry the images inline.
      timeoutMs: UPLOAD_TIMEOUT_MS,
    });
    await throwOnError(res, "Failed to enqueue import job");
    return res.json() as Promise<ImportJobOut>;
  };

  const retryImportJob = async (id: string): Promise<ImportJob> => {
    const res = await apiFetch(`/api/imports/jobs/${id}/retry`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to retry import job");
    return res.json() as Promise<ImportJob>;
  };

  const importJobAnyway = async (id: string): Promise<ImportJob> => {
    const res = await apiFetch(`/api/imports/jobs/${id}/import-anyway`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to import anyway");
    return res.json() as Promise<ImportJob>;
  };

  const submitCapturedHtml = async (
    id: string,
    payload: CapturedHtmlPayload,
  ): Promise<ImportJob> => {
    const res = await apiFetch(`/api/imports/jobs/${id}/captured-html`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await throwOnError(res, "Failed to submit captured page");
    return res.json() as Promise<ImportJob>;
  };

  const cancelImportJob = async (id: string): Promise<ImportJob> => {
    const res = await apiFetch(`/api/imports/jobs/${id}/cancel`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to cancel import job");
    return res.json() as Promise<ImportJob>;
  };

  const dismissImportJob = async (id: string): Promise<void> => {
    const res = await apiFetch(`/api/imports/jobs/${id}/dismiss`, {
      method: "POST",
    });
    await throwOnError(res, "Failed to dismiss import job");
  };

  const registerDevice = async (
    installationId: string,
    token: string,
  ): Promise<void> => {
    const res = await apiFetch("/api/devices", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ installation_id: installationId, token }),
    });
    await throwOnError(res, "Failed to register notifications");
  };

  const unregisterDevice = async (installationId: string): Promise<void> => {
    const res = await apiFetch(
      `/api/devices/${encodeURIComponent(installationId)}`,
      { method: "DELETE" },
    );
    await throwOnError(res, "Failed to unregister notifications");
  };

  const subscribeImportJobs = (
    onSnapshot: (snapshot: ImportJobsSnapshot) => void,
    onEvent: (event: { id: number; type: string; job: ImportJob }) => void,
  ): (() => void) =>
    liveEvents.subscribe("importJobs", (event, id) => {
      const { channel: _channel, event: type, ...payload } = event;
      if (!type) return;
      if (type === "import_jobs.snapshot")
        onSnapshot(payload as unknown as ImportJobsSnapshot);
      else onEvent({ id: id ?? 0, type, job: payload as unknown as ImportJob });
    });

  return {
    enqueueImportJob,
    retryImportJob,
    importJobAnyway,
    submitCapturedHtml,
    cancelImportJob,
    dismissImportJob,
    registerDevice,
    unregisterDevice,
    subscribeImportJobs,
  };
};
