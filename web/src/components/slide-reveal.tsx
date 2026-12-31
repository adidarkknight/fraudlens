"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * Smooth GPU-accelerated scroll-in reveal from left or right.
 * Respects prefers-reduced-motion automatically.
 */
export function SlideReveal({
  from,
  delayMs = 0,
  className = "",
  children,
}: {
  from: "left" | "right";
  delayMs?: number;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.14, rootMargin: "0px 0px -40px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const hiddenTransform = from === "left" ? "-translate-x-14 opacity-0" : "translate-x-14 opacity-0";

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: visible ? `${delayMs}ms` : "0ms",
        transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className={`transform transition-[transform,opacity] duration-700 will-change-transform ${
        visible ? "translate-x-0 opacity-100" : hiddenTransform
      } ${className}`}
    >
      {children}
    </div>
  );
}
