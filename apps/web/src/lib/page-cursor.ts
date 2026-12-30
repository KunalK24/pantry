import { z } from "zod";

const keySchema = z.array(z.union([z.string(), z.number()])).min(1).max(6);

/** The sort key of the last row on a page. */
export type PageKey = Array<string | number>;

export class InvalidPageCursorError extends Error {
  constructor() {
    super("Invalid page cursor");
    this.name = "InvalidPageCursorError";
  }
}

export function comparePageKeys(left: PageKey, right: PageKey): number {
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return left[index] < right[index] ? -1 : 1;
    }
  }
  return 0;
}

export function encodePageCursor(key: PageKey): string {
  return Buffer.from(JSON.stringify(key)).toString("base64url");
}

export function decodePageCursor(cursor: string, sample: PageKey | undefined): PageKey {
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw new InvalidPageCursorError();
  }
  const key = keySchema.safeParse(value);
  const matchesSample = !sample || (key.success && key.data.length === sample.length &&
    key.data.every((part, index) => typeof part === typeof sample[index]));
  if (!key.success || !matchesSample) {
    throw new InvalidPageCursorError();
  }
  return key.data;
}

/**
 * Take the page after a cursor. The cursor holds a sort key rather than a row ID, so
 * paging still works when the last row seen has been changed or deleted since.
 */
export function takePage<T>(
  rows: T[],
  keyOf: (row: T) => PageKey,
  { cursor, limit }: { cursor?: string; limit?: number },
): { rows: T[]; nextCursor: string | null } {
  const sorted = rows.map((row) => ({ row, key: keyOf(row) }))
    .sort((left, right) => comparePageKeys(left.key, right.key));
  const after = cursor ? decodePageCursor(cursor, sorted[0]?.key) : null;
  const remaining = after ? sorted.filter(({ key }) => comparePageKeys(key, after) > 0) : sorted;
  const page = limit ? remaining.slice(0, limit) : remaining;
  return {
    rows: page.map(({ row }) => row),
    nextCursor: page.length > 0 && page.length < remaining.length ? encodePageCursor(page[page.length - 1].key) : null,
  };
}
