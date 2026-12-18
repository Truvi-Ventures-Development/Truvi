import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { requireRole } from "./middleware/auth";
import { Request, Response, NextFunction } from "express";

describe("createApp production hosting", () => {
  const originalEnv = process.env.NODE_ENV;
  let server: ReturnType<ReturnType<typeof createApp>["listen"]> | undefined;

  beforeAll(() => {
    process.env.NODE_ENV = "production";
  });

  afterAll(() => {
    process.env.NODE_ENV = originalEnv;
    server?.close();
  });

  it("serves the built frontend for dashboard and shared presentation deep links", async () => {
    const app = createApp();
    server = app.listen(0);

    await new Promise<void>((resolve) => {
      server?.once("listening", () => resolve());
    });

    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Server did not bind to a port");

    const response = await fetch(`http://127.0.0.1:${address.port}/admin/dashboard`);
    const body = await response.text();
    const presentationResponse = await fetch(
      `http://127.0.0.1:${address.port}/inventory/76da0eb3-4ed2-4e43-86de-ab0b5ba8ad07/presentation`,
    );
    const presentationBody = await presentationResponse.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("cross-origin-opener-policy")).toBe("same-origin-allow-popups");
    expect(body).toContain("<div id=\"root\">");
    expect(presentationResponse.status).toBe(200);
    expect(presentationResponse.headers.get("content-type")).toContain("text/html");
    expect(presentationResponse.headers.get("cross-origin-opener-policy")).toBe("same-origin-allow-popups");
    expect(presentationBody).toContain("<div id=\"root\">");

    const loginResponse = await fetch(`http://127.0.0.1:${address.port}/login`);
    const signupResponse = await fetch(`http://127.0.0.1:${address.port}/signup`);
    expect(loginResponse.headers.get("cross-origin-opener-policy")).toBe("same-origin-allow-popups");
    expect(signupResponse.headers.get("cross-origin-opener-policy")).toBe("same-origin-allow-popups");
    const loginCsp = loginResponse.headers.get("content-security-policy") ?? "";
    expect(loginCsp).toContain("style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style");
    expect(loginCsp).toContain("script-src-attr 'none'");
    const mapFrameSrc = loginCsp.split(";").find((directive) => directive.trim().startsWith("frame-src ")) ?? "";
    expect(mapFrameSrc).toContain("https://maps.google.com");
    expect(mapFrameSrc).toContain("https://www.google.com");
    const mapConnectSrc = loginCsp.split(";").find((directive) => directive.trim().startsWith("connect-src ")) ?? "";
    expect(mapConnectSrc).toContain("https://mapsresources-pa.googleapis.com");
    expect(mapConnectSrc).toContain("https://keyhole-pa.googleapis.com");
    const mapImageSrc = loginCsp.split(";").find((directive) => directive.trim().startsWith("img-src ")) ?? "";
    expect(mapImageSrc).toContain("https://khm.google.com");
    expect(loginCsp).not.toMatch(/script-src[^;]*'unsafe-inline'/);

    const missingAssetResponse = await fetch(
      `http://127.0.0.1:${address.port}/assets/__truvi_missing_chunk__.js`,
    );
    expect(missingAssetResponse.status).toBe(404);
    expect(missingAssetResponse.headers.get("content-type") || "").not.toContain("text/html");

    const unknownSpaRoute = await fetch(`http://127.0.0.1:${address.port}/this-route-does-not-exist`);
    const unknownBody = await unknownSpaRoute.text();
    expect(unknownSpaRoute.status).toBe(404);
    expect(unknownSpaRoute.headers.get("content-type")).toContain("text/html");
    expect(unknownBody).toContain('<div id="root">');

    const healthWhileDatabaseIsUnready = await fetch(`http://127.0.0.1:${address.port}/health`);
    expect(healthWhileDatabaseIsUnready.status).toBe(503);
    const healthPayload = await healthWhileDatabaseIsUnready.json();
    expect(healthPayload.database).toBe("unavailable");
    expect(healthPayload).toHaveProperty("phase");

    const apiWhileDatabaseIsUnready = await fetch(`http://127.0.0.1:${address.port}/api/this-route-does-not-exist`);
    expect(apiWhileDatabaseIsUnready.status).toBe(503);
    const readinessPayload = await apiWhileDatabaseIsUnready.json();
    expect(readinessPayload.error).toBe("database_starting");
    expect(readinessPayload.code).toBe("DATABASE_NOT_READY");
    expect(readinessPayload).toHaveProperty("phase");
    expect(readinessPayload.message).toContain("reconnecting");

    const telemetryResponse = await fetch(`http://127.0.0.1:${address.port}/api/telemetry/frontend-error`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: "window_error",
        name: "Error",
        message: "Test error",
        stack: "Error: Test error",
        page: "/inventory",
      }),
    });
    expect(telemetryResponse.status).toBe(202);
    expect(await telemetryResponse.json()).toEqual({ received: true });

    const invalidTelemetryResponse = await fetch(`http://127.0.0.1:${address.port}/api/telemetry/frontend-error`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: "window_error",
        name: "Error",
        message: "Test error",
        cookies: "must-not-be-accepted",
      }),
    });
    expect(invalidTelemetryResponse.status).toBe(400);
  });

  it("blocks CP ambassadors until onboarding verification is complete", () => {
    const middleware = requireRole("CP");
    const req = { user: { role: "CP", approvalStatus: "APPROVED", onboardingVerified: false } } as Request;
    const res = {
      status: (code: number) => ({ json: (payload: unknown) => ({ code, payload }) }),
    } as unknown as Response;
    const next = vi.fn();

    const result = middleware(req, res, next as NextFunction);

    expect(result).toEqual({ code: 403, payload: { error: "Complete onboarding verification to access project details" } });
    expect(next).not.toHaveBeenCalled();
  });
});
