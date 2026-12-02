"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Marks `[data-reveal]` elements as shown when they scroll into view. Elements are
 * only hidden once this has mounted (html.fs-js), so content never depends on JS.
 */
export function RevealObserver() {
  useEffect(() => {
    const root = document.documentElement;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (reducedMotion() || !("IntersectionObserver" in window)) {
      els.forEach((el) => el.setAttribute("data-shown", ""));
      return;
    }
    // Anything already on screen is shown immediately (no flash on load or anchor jumps).
    const vh = window.innerHeight;
    els.forEach((el) => el.getBoundingClientRect().top < vh * 0.95 && el.setAttribute("data-shown", ""));
    root.classList.add("fs-js");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          // Also reveal anything already scrolled past (fast scrolls, anchor jumps).
          if (e.isIntersecting || e.boundingClientRect.bottom < 0) {
            e.target.setAttribute("data-shown", "");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    els.filter((el) => !el.hasAttribute("data-shown")).forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      root.classList.remove("fs-js");
    };
  }, []);
  return null;
}

/** Gentle vertical/horizontal drift tied to scroll position (hero truck). */
export function Parallax({ children, factor = 0.06, className }: { children: React.ReactNode; factor?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = Math.min(window.scrollY, 900);
      el.style.transform = `translate3d(${(-y * factor).toFixed(1)}px, ${(y * factor * 0.35).toFixed(1)}px, 0)`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [factor]);
  return (
    <div ref={ref} className={className} style={{ willChange: "transform" }}>
      {children}
    </div>
  );
}

/**
 * Muted looping operations footage. Loads only when near the viewport, plays only
 * while visible, and does not autoplay for visitors who prefer reduced motion.
 */
export function OperationsVideo({ src, poster, label }: { src: string; poster: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const userPaused = useRef(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (reducedMotion()) userPaused.current = true;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          if (!v.src) {
            v.src = src;
            v.load();
          }
          if (!userPaused.current) v.play().catch(() => undefined);
        } else if (!v.paused) {
          v.pause();
        }
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [src]);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (!v.src) {
      v.src = src;
      v.load();
    }
    if (v.paused) {
      userPaused.current = false;
      v.play().catch(() => undefined);
    } else {
      userPaused.current = true;
      v.pause();
    }
  };

  return (
    <div className="relative h-full w-full">
      <video
        ref={ref}
        className="h-full w-full object-cover"
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        onClick={toggle}
        className="absolute bottom-4 right-4 inline-flex size-10 items-center justify-center rounded-full bg-white/90 text-fs-navy shadow-md backdrop-blur transition hover:bg-white"
        aria-label={playing ? "Pause video" : "Play video"}
      >
        {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="ml-0.5 size-4" aria-hidden="true" />}
      </button>
    </div>
  );
}
