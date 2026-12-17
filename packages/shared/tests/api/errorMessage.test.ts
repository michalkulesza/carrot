import { describe, expect, it } from "vitest";
import { createApiCore } from "../../src/api/core";
import { errorMessage } from "../../src/api/errorMessage";
import { ApiError, NetworkError, RateLimitError, TimeoutError } from "../../src/api/errors";

const t = (key: string) => `t:${key}`;

const core = createApiCore({ baseUrl: "", getAuthHeaders: () => ({}) });
const failure = async (status: number, body: unknown): Promise<unknown> => {
  const res = new Response(JSON.stringify(body), { status });
  try {
    await core.throwOnError(res, "fallback");
  } catch (e) {
    return e;
  }
  return null;
};

describe("throwOnError code parsing", () => {
  it("uses a string detail as the code", async () => {
    const err = (await failure(400, { detail: "LOGIN_BAD_CREDENTIALS" })) as ApiError;
    expect(err.code).toBe("LOGIN_BAD_CREDENTIALS");
    expect(err.status).toBe(400);
  });

  it("uses detail.code from a structured detail", async () => {
    const err = (await failure(409, { detail: { code: "recipe_changed" } })) as ApiError;
    expect(err.code).toBe("recipe_changed");
  });
});

describe("errorMessage", () => {
  it("maps known codes to translation keys", async () => {
    expect(errorMessage(await failure(400, { detail: "LOGIN_BAD_CREDENTIALS" }), t, "x")).toBe(
      "t:auth.invalidCredentials",
    );
    expect(
      errorMessage(await failure(400, { detail: "REGISTER_USER_ALREADY_EXISTS" }), t, "x"),
    ).toBe("t:errors.emailTaken");
    expect(errorMessage(await failure(404, { detail: "Recipe not found" }), t, "x")).toBe(
      "t:errors.recipeNotFound",
    );
  });

  it("never returns raw server text for unknown codes", async () => {
    expect(errorMessage(await failure(500, { detail: "Boom internal" }), t, "fb.key")).toBe(
      "t:fb.key",
    );
  });

  it("maps timeout, network and rate-limit errors", () => {
    expect(errorMessage(new TimeoutError(), t, "x")).toBe("t:common.requestTimedOut");
    expect(errorMessage(new NetworkError("offline"), t, "x")).toBe("t:common.deviceOffline");
    expect(errorMessage(new RateLimitError(null), t, "x")).toBe("t:auth.rateLimited");
  });

  it("falls back for non-API errors", () => {
    expect(errorMessage(new Error("raw english"), t, "fb.key")).toBe("t:fb.key");
    expect(errorMessage("weird", t, "fb.key")).toBe("t:fb.key");
  });
});

describe("structured CSV errors", () => {
  const tp = (key: string, params?: Record<string, unknown>) => `${key}|${JSON.stringify(params ?? {})}`;

  it("passes the row and column to the translation", async () => {
    const err = await failure(400, {
      detail: { code: "CSV_INVALID_ROW", row: 3, column: "servings", message: "Invalid CSV: row 3" },
    });
    expect(errorMessage(err, tp, "x")).toBe('errors.csvInvalidRow|{"row":3,"column":"servings"}');
  });

  it("passes the maximum for too-many-rows", async () => {
    const err = await failure(413, { detail: { code: "CSV_TOO_MANY_ROWS", max: 1000, message: "m" } });
    expect(errorMessage(err, tp, "x")).toBe('errors.csvTooManyRows|{"max":1000}');
  });
});
