const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export function youtubeVideoUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  // A plain origin prefix excludes URL credentials; host equality excludes custom ports.
  if (!["http:", "https:"].includes(url.protocol) ||
    !url.href.startsWith(`${url.origin}/`) || url.host !== url.hostname) {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  let videoId: string | null = null;
  if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(host)) {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length === 2 && parts[0] === "shorts") {
      videoId = parts[1];
    } else if (parts.length === 1 && parts[0] === "watch") {
      videoId = url.searchParams.get("v");
    }
  } else if (host === "youtu.be") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length === 1) {
      videoId = parts[0];
    }
  }

  return videoId && VIDEO_ID.test(videoId)
    ? `https://www.youtube.com/watch?v=${videoId}`
    : null;
}

export function isYoutubeHost(raw: string): boolean {
  try {
    return ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(new URL(raw).hostname.toLowerCase().replace(/\.$/, ""));
  } catch {
    return false;
  }
}
