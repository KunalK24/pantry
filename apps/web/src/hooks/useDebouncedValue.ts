"use client";

import { useEffect, useState } from "react";

/** Follows a value once it has stopped changing, so typing does not send a request per key. */
export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timeout = window.setTimeout(() => setSettled(value), delayMs);
    return () => window.clearTimeout(timeout);
  }, [value, delayMs]);
  return settled;
}
