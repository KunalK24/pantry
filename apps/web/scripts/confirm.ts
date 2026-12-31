import { createInterface } from "node:readline/promises";

/** Asks before a change that affects someone else's account. Anything but yes means no. */
export async function confirm(question: string) {
  if (!process.stdin.isTTY) {
    throw new Error("Run this in a terminal so you can confirm it. Nothing was changed.");
  }
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(es)?$/i.test((await terminal.question(`${question} (y/N) `)).trim());
  } finally {
    terminal.close();
  }
}
