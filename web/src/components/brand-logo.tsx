"use client";

import React from "react";
import { useTheme } from "@/components/providers";

export function BrandLogo({
  iconOnly = false,
  size = 30,
}: {
  iconOnly?: boolean;
  size?: number;
}) {
  const { resolved } = useTheme();
  const isDark = resolved === "dark";

  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <img
        src={isDark ? "/brand/icon-dark.svg" : "/brand/icon-light.svg"}
        alt=""
        width={size}
        height={size}
        className="shrink-0"
      />
      {!iconOnly ? (
        <span className="font-heading text-lg font-extrabold tracking-tight text-fg">
          fraudlens
        </span>
      ) : null}
    </span>
  );
}
