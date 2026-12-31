import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parse } from "dotenv";

const PRODUCTION_FILE = join(homedir(), ".pantry-production.env");
const DEV_FILE = fileURLToPath(new URL("../.env", import.meta.url));
const DEV_ORIGIN = "http://localhost:3000";

const PRODUCTION_TEMPLATE = `# Pantry production settings, used only by "pnpm invite", "pnpm plus" and "pnpm moderate".
# Keep this file private. It gives full access to everyone's data.

# Neon > your production branch > Connect > copy the postgresql:// connection string.
DATABASE_URL=""

# The live site address (for example, https://pantry.example.com).
APP_ORIGIN=""
`;

type SettingsFiles = { productionFile: string; devFile: string };

const DEFAULT_FILES: SettingsFiles = { productionFile: PRODUCTION_FILE, devFile: DEV_FILE };

function readSettings(file: string) {
  return existsSync(file) ? parse(readFileSync(file)) : null;
}

/** Host and database name, so pooled and direct addresses of one database match. Never includes the password. */
function describeDatabase(databaseUrl: string | undefined, file: string) {
  if (!databaseUrl) {
    throw new Error(`DATABASE_URL is empty in ${file}.`);
  }
  if (!/^postgres(ql)?:\/\//.test(databaseUrl) || !URL.canParse(databaseUrl)) {
    throw new Error(`DATABASE_URL in ${file} must be a connection string starting with postgresql://.`);
  }
  const { hostname, pathname } = new URL(databaseUrl);
  return `${hostname.replace("-pooler.", ".")}${pathname}`;
}

function parseLiveOrigin(origin: string | undefined, file: string) {
  const url = origin && URL.canParse(origin) ? new URL(origin) : null;
  if (!url || url.protocol !== "https:" || url.hostname === "localhost" || url.href !== `${url.origin}/`) {
    throw new Error(`APP_ORIGIN in ${file} must be the live site address, such as https://pantry.example.com.`);
  }
  return url.origin;
}

/** Chooses the database to use. Production is the default, and is refused if it is really the dev one. */
export function resolveTarget(isDev: boolean, { productionFile, devFile }: SettingsFiles = DEFAULT_FILES) {
  const dev = readSettings(devFile);

  if (isDev) {
    const database = describeDatabase(dev?.DATABASE_URL, devFile);
    return { databaseUrl: dev?.DATABASE_URL, origin: DEV_ORIGIN, label: `DEV · ${database}` };
  }

  const production = readSettings(productionFile);
  if (!production) {
    throw new Error("Production is not set up on this computer yet. Run: pnpm invite --setup");
  }
  const database = describeDatabase(production.DATABASE_URL, productionFile);
  const origin = parseLiveOrigin(production.APP_ORIGIN, productionFile);
  if (dev?.DATABASE_URL && describeDatabase(dev.DATABASE_URL, devFile) === database) {
    throw new Error(
      `${productionFile} and ${devFile} point at the same database. Nothing was changed. ` +
      "Fix the wrong one, or add --dev to use the dev database.",
    );
  }
  return { databaseUrl: production.DATABASE_URL, origin, label: `PRODUCTION · ${origin} · ${database}` };
}

/** Prints which database is in use before connecting to it. */
export async function connectToDatabase(isDev: boolean) {
  const { databaseUrl, origin, label } = resolveTarget(isDev);
  console.log(label);

  // The shared client reads DATABASE_URL when it is first imported, so this has to come first.
  process.env.DATABASE_URL = databaseUrl;
  const { prisma } = await import("@/lib/prisma");
  return { prisma, origin };
}

/** Creates the settings file for the owner to fill in. Never replaces an existing one. */
export function createProductionSettings(file = PRODUCTION_FILE) {
  const isNew = !existsSync(file);
  if (isNew) {
    writeFileSync(file, PRODUCTION_TEMPLATE, { mode: 0o600, flag: "wx" });
  }
  chmodSync(file, 0o600);
  console.log(`${isNew ? "Created" : "Already exists:"} ${file}`);
  console.log(`Fill in the two values and save. To open it, run: open -e "${file}"`);
  console.log("Then check it with: pnpm invite --list");
}
