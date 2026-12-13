import { describe, expect, it } from "vitest";

import { isYoutubeHost, youtubeVideoUrl } from "./youtube-video-url";

describe("YouTube video URL", () => {
  it.each([
    "https://www.youtube.com/shorts/AbC123_-xyz?feature=share",
    "https://m.youtube.com/watch?v=AbC123_-xyz&t=12",
    "https://youtu.be/AbC123_-xyz?si=tracking",
    "http://youtube.com/shorts/AbC123_-xyz",
  ])("canonicalizes a video URL without tracking parameters: %s", (raw) => {
    expect(youtubeVideoUrl(raw)).toBe("https://www.youtube.com/watch?v=AbC123_-xyz");
  });

  it.each([
    "https://youtube.com/shorts/invalid",
    "https://youtube.com/playlist?list=AbC123_-xyz",
    "https://youtube.com.evil.example/shorts/AbC123_-xyz",
    "https://user@youtube.com/shorts/AbC123_-xyz",
    "https://user:password@youtube.com/shorts/AbC123_-xyz",
    "https://youtube.com:8443/shorts/AbC123_-xyz",
  ])("rejects a URL that is not a supported video: %s", (raw) => {
    expect(youtubeVideoUrl(raw)).toBeNull();
  });

  it("identifies malformed links on a YouTube host for a clear failure", () => {
    expect(isYoutubeHost("https://youtube.com/shorts/invalid")).toBe(true);
    expect(isYoutubeHost("https://youtube.com.evil.example/shorts/AbC123_-xyz")).toBe(false);
  });
});
