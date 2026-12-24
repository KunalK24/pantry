"use client";

import { useEffect, useRef, useState } from "react";

type LoopingVideoProps = {
  /** Path without an extension; .mp4 and the poster sit next to each other in public/landing. */
  src: string;
  poster: string;
  /** Says what the recording shows, for people who cannot see it. */
  label: string;
  width: number;
  height: number;
  className?: string;
};

/**
 * A silent screen recording that plays while it is on screen. Nothing downloads until it is close
 * to view, and it waits for the play button when the visitor prefers reduced motion.
 */
export default function LoopingVideo({ src, poster, label, width, height, className }: LoopingVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  // Set once the visitor uses the button, so scrolling does not override their choice.
  const isPausedByVisitorRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        video.pause();
      } else if (!reducedMotion.matches && !isPausedByVisitorRef.current) {
        // Browsers can refuse autoplay, such as in Low Power Mode. The poster and button remain.
        video.play().catch(() => undefined);
      }
    }, { threshold: 0.35 });
    observer.observe(video);

    return () => observer.disconnect();
  }, []);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    isPausedByVisitorRef.current = !video.paused;
    if (video.paused) {
      video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }

  return (
    <div className="relative">
      <video
        aria-label={label}
        className={className}
        height={height}
        loop
        muted
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        playsInline
        poster={poster}
        preload="none"
        ref={videoRef}
        role="img"
        width={width}
      >
        <source src={src} type="video/mp4" />
      </video>
      <button
        aria-label={`${isPlaying ? "Pause" : "Play"} recording: ${label}`}
        className="absolute bottom-3 right-3 flex size-11 items-center justify-center rounded-full bg-[#24342b]/85 text-white transition-colors hover:bg-[#24342b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        onClick={togglePlayback}
        type="button"
      >
        <svg aria-hidden="true" className="size-4" fill="currentColor" viewBox="0 0 16 16">
          {isPlaying ? <path d="M3 2h3.5v12H3zM9.5 2H13v12H9.5z" /> : <path d="M4 2l10 6-10 6z" />}
        </svg>
      </button>
    </div>
  );
}
