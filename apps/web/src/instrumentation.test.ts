import { afterEach, expect, it, vi } from "vitest";

import { onRequestError } from "./instrumentation";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("logs the route without the tokens carried in the URL or headers", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const write = vi.spyOn(console, "error").mockImplementation(() => undefined);

  await onRequestError(
    new Error("boom"),
    { path: "/reset-password?token=reset-secret", method: "GET", headers: { cookie: "pantry_session=cookie-secret" } },
    { routerKind: "App Router", routePath: "/reset-password", routeType: "render", renderSource: "server-rendering", revalidateReason: undefined },
  );

  const line = String(write.mock.calls[0][0]);
  expect(JSON.parse(line)).toMatchObject({ event: "request.unhandled_error", route: "/reset-password" });
  expect(line).not.toContain("secret");
});
