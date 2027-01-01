import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSessionUserMock } = vi.hoisted(() => ({
  getSessionUserMock: vi.fn(),
}));

vi.mock("@/services/auth-service", () => ({
  getSessionUser: getSessionUserMock,
  SESSION_MAX_AGE_SECONDS: 60 * 60 * 24 * 30,
}));

import { proxy } from "@/proxy";

function request(pathname: string, cookie?: string) {
  return new NextRequest(`http://localhost:3000${pathname}`, {
    headers: cookie ? { cookie } : undefined,
  });
}

function locationPath(response: Response) {
  const location = response.headers.get("location");

  return location ? new URL(location).pathname : null;
}

function rewritePath(response: Response) {
  const rewrite = response.headers.get("x-middleware-rewrite");

  return rewrite ? new URL(rewrite).pathname : null;
}

describe("proxy page auth redirects", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects app pages to sign-in when no session cookie exists", async () => {
    const response = await proxy(request("/recipes"));

    expect(response.status).toBe(307);
    expect(locationPath(response)).toBe("/sign-in");
    expect(getSessionUserMock).not.toHaveBeenCalled();
  });

  it("opens a friend's invite signed out or in, but keeps Friends for people signed in", async () => {
    for (const cookie of [undefined, "session=anything"]) {
      const response = await proxy(request("/friends/invite", cookie));
      expect(response.headers.get("location")).toBeNull();
      expect(rewritePath(response)).toBeNull();
    }
    expect(locationPath(await proxy(request("/friends")))).toBe("/sign-in");
    expect(locationPath(await proxy(request("/friends/recipes/r")))).toBe("/sign-in");
    expect(locationPath(await proxy(request("/recipe-ideas/r")))).toBe("/sign-in");
  });

  it("shows the landing page at / to signed-out visitors", async () => {
    const response = await proxy(request("/"));

    expect(response.headers.get("location")).toBeNull();
    expect(rewritePath(response)).toBe("/welcome");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(getSessionUserMock).not.toHaveBeenCalled();
  });

  it("shows the landing page and clears the cookie when a session has ended", async () => {
    getSessionUserMock.mockResolvedValue(null);

    const response = await proxy(request("/", "pantry_session=expired-token"));

    expect(rewritePath(response)).toBe("/welcome");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("keeps the signed-in home at /", async () => {
    getSessionUserMock.mockResolvedValue({ id: "user-1", email: "cook@example.com" });

    const response = await proxy(request("/", "pantry_session=valid-token"));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(rewritePath(response)).toBeNull();
  });

  it("does not show the landing page to a signed-in user when the session lookup fails", async () => {
    getSessionUserMock.mockRejectedValue(new Error("Database unavailable"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await proxy(request("/", "pantry_session=valid-token"));

      expect(response.status).toBe(503);
      expect(rewritePath(response)).toBeNull();
      expect(response.headers.get("set-cookie")).toBeNull();
    } finally {
      log.mockRestore();
    }
  });

  it("sends the landing page's own address to /", async () => {
    expect(locationPath(await proxy(request("/welcome")))).toBe("/");
  });

  it.each(["/recipes", "/pantry", "/meal-planner", "/grocery-list", "/account"])(
    "keeps %s behind sign-in",
    async (path) => {
      expect(locationPath(await proxy(request(path)))).toBe("/sign-in");
    },
  );

  it("allows public auth pages when signed out", async () => {
    const response = await proxy(request("/sign-in"));

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it.each(["/forgot-password", "/reset-password"])("opens %s signed in or out", async (path) => {
    expect((await proxy(request(path))).status).toBe(200);
    getSessionUserMock.mockResolvedValue({ id: "user-1", email: "cook@example.com" });
    const response = await proxy(request(path, "pantry_session=token"));
    expect(response.headers.get("location")).toBeNull();
  });

  it("requires a session for the account page", async () => {
    expect(locationPath(await proxy(request("/account")))).toBe("/sign-in");
  });

  it("does not treat an arbitrary invalid session cookie as a valid page session", async () => {
    getSessionUserMock.mockResolvedValue(null);

    const response = await proxy(
      request("/recipes", "pantry_session=unknown-token"),
    );

    expect(response.status).toBe(307);
    expect(locationPath(response)).toBe("/sign-in");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("preserves the session cookie when its lookup fails", async () => {
    getSessionUserMock.mockRejectedValue(new Error("Database unavailable"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await proxy(
        request("/recipes", "pantry_session=valid-token"),
      );

      expect(response.status).toBe(503);
      expect(response.headers.get("set-cookie")).toBeNull();
      expect(response.headers.get("location")).toBeNull();
    } finally {
      log.mockRestore();
    }
  });

  it("redirects signed-in users away from auth pages", async () => {
    getSessionUserMock.mockResolvedValue({
      id: "auth-user",
      email: "cook@example.com",
    });

    const response = await proxy(
      request("/sign-in", "pantry_session=valid-token"),
    );

    expect(response.status).toBe(307);
    expect(locationPath(response)).toBe("/");
  });
});
