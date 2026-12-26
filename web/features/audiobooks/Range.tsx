"use client";

import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** A slider whose track is filled up to its handle. */
export function Range({ value, min = 0, max, className, ...rest }: Omit<ComponentProps<"input">, "value" | "min" | "max"> & { value: number; min?: number; max: number }) {
  const part = max > min ? ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100 : 0;
  return <input type="range" value={value} min={min} max={max} className={cn("tablet-range", className)} style={{ "--part": `${part}%` } as React.CSSProperties} {...rest} />;
}
