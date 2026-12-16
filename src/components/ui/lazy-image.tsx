"use client";

import type { ImgHTMLAttributes } from "react";
import { assetSrcSet, assetUrl } from "@/lib/cdn";

export type LazyImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet"> & {
  src: string;
  srcSet?: string;
  /** Above-the-fold artwork should load eagerly; everything else is lazy. */
  priority?: boolean;
};

/**
 * Image primitive that resolves its source through the optional CDN and asks
 * the browser to defer off-screen decoding (`loading="lazy"` +
 * `decoding="async"`) unless it is marked as a priority image.
 */
export default function LazyImage({
  src,
  srcSet,
  priority = false,
  loading,
  decoding,
  fetchPriority,
  ...props
}: LazyImageProps) {
  return (
    <img
      {...props}
      className={`lazy-image${props.className ? ` ${props.className}` : ""}`}
      src={assetUrl(src)}
      srcSet={assetSrcSet(srcSet)}
      loading={loading ?? (priority ? "eager" : "lazy")}
      decoding={decoding ?? "async"}
      fetchPriority={priority ? "high" : fetchPriority}
      data-lazy={priority ? "eager" : "lazy"}
    />
  );
}
