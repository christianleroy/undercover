import { afterEach, expect, it, vi } from "vitest";
import { ApiError, api } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

function respond(body: unknown, status: number, statusText = "") {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json(body, { status, statusText })),
  );
}

it("raises the backend's reason when it refuses", async () => {
  respond({ detail: "No claim CLM-9999" }, 404);
  const error = await api.claims().catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).status).toBe(404);
  expect((error as ApiError).message).toBe("No claim CLM-9999");
});

it("falls back to the status text when there's no plain reason", async () => {
  respond({ detail: [{ msg: "Field required" }] }, 422, "Unprocessable");
  await expect(api.claims()).rejects.toThrow("Unprocessable");
  respond({}, 500, "Server Error");
  await expect(api.claims()).rejects.toThrow("Server Error");
});
