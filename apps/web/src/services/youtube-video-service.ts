import { z } from "zod";

import { logger } from "@/lib/logger";

/** Longer videos cost more to read, and often time out. */
export const MAX_VIDEO_SECONDS = 20 * 60;
const LOOKUP_TIMEOUT_MS = 8_000;

const videoListSchema = z.object({
  items: z.array(z.object({ contentDetails: z.object({ duration: z.string() }) })),
});

type VideoLength =
  | { status: "known"; seconds: number }
  | { status: "unchecked" | "not_found" | "unavailable" };

/** Reads a length such as "PT1H2M3S". */
function durationSeconds(duration: string): number | null {
  const match = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(duration);
  if (!match) {
    return null;
  }
  const [weeks, days, hours, minutes, seconds] = match.slice(1).map((part) => Number(part ?? 0));
  return (((weeks * 7 + days) * 24 + hours) * 60 + minutes) * 60 + seconds;
}

/** Asks YouTube how long a video is, before paying to have it read. */
export async function getYoutubeVideoLength(videoId: string, signal?: AbortSignal): Promise<VideoLength> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    logger.warn("youtube.length_unchecked", { reason: "YOUTUBE_API_KEY is not set" });
    return { status: "unchecked" };
  }
  const timeout = AbortSignal.timeout(LOOKUP_TIMEOUT_MS);
  try {
    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(videoId)}`,
      { headers: { "x-goog-api-key": key }, signal: signal ? AbortSignal.any([signal, timeout]) : timeout },
    );
    if (!response.ok) {
      logger.warn("youtube.length_rejected", { status: response.status });
      await response.body?.cancel().catch(() => undefined);
      return { status: "unavailable" };
    }
    const [video] = videoListSchema.parse(await response.json()).items;
    if (!video) {
      return { status: "not_found" };
    }
    const seconds = durationSeconds(video.contentDetails.duration);
    // A live stream has no length yet.
    return seconds ? { status: "known", seconds } : { status: "not_found" };
  } catch (error) {
    logger.warn("youtube.length_failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return { status: "unavailable" };
  }
}
