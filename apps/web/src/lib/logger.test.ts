import { afterEach, describe, expect, it, vi } from "vitest";

import { logger, serializeError } from "./logger";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("serializeError", () => {
  it("drops the saved values that Prisma prints before the reason", () => {
    const error = Object.assign(new Error(
      'Invalid `prisma.pantryItem.create()` invocation:\n{\n  data: { name: "secret truffles" }\n}\n\nUnique constraint failed',
    ), { name: "PrismaClientKnownRequestError", code: "P2002" });
    const result = serializeError(error);

    expect(result).toMatchObject({ code: "P2002", message: "Unique constraint failed" });
    expect(JSON.stringify(result)).not.toContain("truffles");
    expect(result.stack).toMatch(/^\s+at /);
  });

  it("masks emails and connection credentials, including in causes", () => {
    const error = new Error("Failed for cook@example.com", {
      cause: new Error("Cannot reach postgresql://admin:hunter2@db.example.com/pantry"),
    });
    const text = JSON.stringify(serializeError(error));

    expect(text).not.toContain("cook@example.com");
    expect(text).not.toContain("hunter2");
  });

  it("omits JSON parse messages, which quote the input", () => {
    let caught: unknown;
    try {
      JSON.parse("grandma's recipe");
    } catch (error) {
      caught = error;
    }
    expect(JSON.stringify(serializeError(caught))).not.toContain("grandma");
  });

  it("keeps the reason from an ErrorEvent, which the Neon driver throws when the database is unreachable", () => {
    class ErrorEvent {
      get message() { return "connect ECONNREFUSED"; }
      get error() { return Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }); }
    }
    expect(serializeError(new ErrorEvent())).toMatchObject({
      name: "ErrorEvent", message: "connect ECONNREFUSED", cause: { code: "ECONNREFUSED" },
    });
  });

  it("stops at circular causes and accepts thrown values that are not errors", () => {
    const error = new Error("loop");
    error.cause = error;

    expect(() => JSON.stringify(serializeError(error))).not.toThrow();
    expect(serializeError("private text")).toEqual({ name: "NonErrorThrown", message: "string" });
  });
});

it("writes one JSON line per event in production", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "0123456789abcdef");
  const write = vi.spyOn(console, "error").mockImplementation(() => undefined);

  logger.error("request.failed", new Error("line one\nline two"), { method: "GET", route: "/api/home" });

  const [line, ...rest] = write.mock.calls[0];
  expect(rest).toEqual([]);
  expect(line).not.toContain("\n");
  expect(JSON.parse(line)).toMatchObject({
    level: "error", event: "request.failed", method: "GET", route: "/api/home", release: "0123456",
    error: { name: "Error" },
  });
});
