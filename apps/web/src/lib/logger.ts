/**
 * Structured server logs. Production writes one JSON object per line so the host can
 * search by field; development keeps the readable console output.
 *
 * Fields must never hold credentials, request bodies, or recipe and pantry contents.
 */
type LogLevel = "info" | "warn" | "error";
type LogFields = Record<string, string | number | boolean | null | undefined>;

type SerializedError = {
  name: string;
  message?: string;
  code?: string;
  status?: number;
  stack?: string;
  cause?: SerializedError;
};

const MAX_MESSAGE_CHARS = 500;
const MAX_STACK_LINES = 20;
const MAX_CAUSE_DEPTH = 3;

function redact(text: string) {
  return text
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s/@]+@/gi, "[credentials]@")
    .replace(/[^\s@"'`(<=]+@[^\s@"'`)>]+\.[a-z]{2,}/gi, "[email]")
    .slice(0, MAX_MESSAGE_CHARS);
}

function safeMessage(error: Error): string | undefined {
  // JSON syntax errors quote the text that failed to parse.
  if (error instanceof SyntaxError) {
    return undefined;
  }
  // Prisma prints the whole query, including the values being saved, before the reason.
  if (error.name.startsWith("PrismaClient")) {
    return redact(error.message.trim().split("\n").at(-1) ?? "");
  }
  return redact(error.message);
}

/** The Neon driver throws an ErrorEvent, not an Error, when it cannot reach the database. */
function serializeNonError(thrown: unknown, depth: number): SerializedError {
  if (typeof thrown !== "object" || thrown === null) {
    return { name: "NonErrorThrown", message: typeof thrown };
  }
  return {
    name: thrown.constructor?.name ?? "Object",
    message: "message" in thrown && typeof thrown.message === "string" ? redact(thrown.message) : undefined,
    cause: "error" in thrown && thrown.error instanceof Error && depth < MAX_CAUSE_DEPTH
      ? serializeError(thrown.error, depth + 1)
      : undefined,
  };
}

export function serializeError(error: unknown, depth = 0): SerializedError {
  if (!(error instanceof Error)) {
    return serializeNonError(error, depth);
  }
  const code = "code" in error && typeof error.code === "string" ? error.code : undefined;
  const status = "status" in error && typeof error.status === "number" ? error.status : undefined;
  // Stacks begin with the unredacted message, so keep only the frames.
  const frames = error.stack?.split("\n").filter((line) => /^\s+at /.test(line)).slice(0, MAX_STACK_LINES);
  return {
    name: error.name,
    message: safeMessage(error),
    code,
    status,
    stack: frames?.length ? frames.join("\n") : undefined,
    cause: error.cause !== undefined && depth < MAX_CAUSE_DEPTH
      ? serializeError(error.cause, depth + 1)
      : undefined,
  };
}

function write(level: LogLevel, event: string, fields: LogFields, error?: unknown) {
  if (process.env.NODE_ENV !== "production") {
    console[level](`[${event}]`, fields, ...(error === undefined ? [] : [error]));
    return;
  }
  console[level](JSON.stringify({
    ...fields,
    level,
    event,
    time: new Date().toISOString(),
    release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7),
    error: error === undefined ? undefined : serializeError(error),
  }));
}

export const logger = {
  info: (event: string, fields: LogFields = {}) => write("info", event, fields),
  warn: (event: string, fields: LogFields = {}) => write("warn", event, fields),
  error: (event: string, error: unknown, fields: LogFields = {}) => write("error", event, fields, error),
};
