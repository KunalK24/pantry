import { mkdtempSync, rmSync, statSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProductionSettings, resolveTarget } from "./access-database";

const PRODUCTION_URL = "postgresql://owner:secret@live-pooler.neon.example/pantry";
const DEV_URL = "postgresql://owner:secret@dev.neon.example/pantry";

describe("access database settings", () => {
  let folder: string;
  let files: { productionFile: string; devFile: string };

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "pantry-access-"));
    files = { productionFile: join(folder, "production.env"), devFile: join(folder, "dev.env") };
    writeFileSync(files.devFile, `DATABASE_URL="${DEV_URL}"\nAPP_ORIGIN=https://pantry.example.com/\n`);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(folder, { recursive: true });
  });

  function writeProduction(databaseUrl: string, origin = "https://pantry.example.com") {
    writeFileSync(files.productionFile, `DATABASE_URL="${databaseUrl}"\nAPP_ORIGIN="${origin}"\n`);
  }

  it("uses production by default and never shows the password", () => {
    writeProduction(PRODUCTION_URL);

    const target = resolveTarget(false, files);

    expect(target).toEqual({
      databaseUrl: PRODUCTION_URL,
      origin: "https://pantry.example.com",
      label: "PRODUCTION · https://pantry.example.com · live.neon.example/pantry",
    });
  });

  it("uses the dev database only when asked", () => {
    writeProduction(PRODUCTION_URL);

    expect(resolveTarget(true, files)).toMatchObject({
      databaseUrl: DEV_URL,
      origin: "http://localhost:3000",
      label: "DEV · dev.neon.example/pantry",
    });
  });

  it("does not fall back to dev when production is not set up", () => {
    expect(() => resolveTarget(false, files)).toThrow("pnpm invite --setup");
  });

  it("refuses production settings that point at the dev database, pooled or not", () => {
    writeProduction("postgresql://owner:other@dev-pooler.neon.example/pantry?sslmode=require");

    expect(() => resolveTarget(false, files)).toThrow("point at the same database");
  });

  it.each(["http://pantry.example.com", "https://localhost", "https://pantry.example.com/sign-in", "pantry.example.com", ""])(
    "refuses %j as the live site",
    (origin) => {
      writeProduction(PRODUCTION_URL, origin);

      expect(() => resolveTarget(false, files)).toThrow("APP_ORIGIN");
    },
  );

  it("accepts a slash at the end of the live site address", () => {
    writeProduction(PRODUCTION_URL, "https://pantry.example.com/");

    expect(resolveTarget(false, files).origin).toBe("https://pantry.example.com");
  });

  it("does not repeat an invalid connection string in the error", () => {
    writeProduction("psql postgresql://owner:secret@live.neon.example/pantry");

    expect(() => resolveTarget(false, files)).toThrow(/^(?!.*secret).*must be a connection string/);
  });

  it("creates a private settings file and never replaces it", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});

    createProductionSettings(files.productionFile);
    expect(statSync(files.productionFile).mode & 0o777).toBe(0o600);
    expect(() => resolveTarget(false, files)).toThrow("DATABASE_URL is empty");

    writeProduction(PRODUCTION_URL);
    createProductionSettings(files.productionFile);
    expect(readFileSync(files.productionFile, "utf8")).toContain(PRODUCTION_URL);
  });
});
