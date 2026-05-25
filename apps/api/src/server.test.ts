import { describe, expect, it } from "vitest";
import { buildServer } from "./server.js";

describe("api server", () => {
  it("serves health", async () => {
    const server = await buildServer();
    const response = await server.inject({ method: "GET", url: "/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok", service: "api" });

    await server.close();
  });
});
