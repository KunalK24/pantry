import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createUsageMeter } from "./ai-usage";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("judges a call that never answered by how long it ran", () => {
  const canceled = createUsageMeter();
  canceled.startGeminiCall({ textLength: 200 });
  vi.advanceTimersByTime(1_500);
  expect(canceled.total()).toEqual({ costMicros: 1_950, inputTokens: 100, outputTokens: 240 });

  const timedOut = createUsageMeter();
  timedOut.startGeminiCall({ imageCount: 1 });
  vi.advanceTimersByTime(40_000);
  expect(timedOut.total()).toEqual({ costMicros: 49_680, inputTokens: 1_120, outputTokens: 6_400 });
});

it("keeps what an answered call really cost, however long ago it was", () => {
  const meter = createUsageMeter();
  meter.startGeminiCall({ textLength: 200 }).answered({ usage: { total_input_tokens: 10, total_output_tokens: 2 } });
  vi.advanceTimersByTime(60_000);
  expect(meter.total().costMicros).toBe(30);
});
