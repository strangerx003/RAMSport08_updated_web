import type { ImgHTMLAttributes } from "react";
import { assetUrl } from "@/lib/cdn";

/** The approved RAMSport mark. Keep this component as the single source for
 *  visible product branding so future screens do not reintroduce placeholder
 *  letter marks. The source resolves through the optional CDN helper. */
export default function BrandLogo({ className = "", alt = "RAMSport", src, loading = "eager", decoding = "async", ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const source = typeof src === "string" && src ? src : "/brand/ramsport-logo.png";
  return <img className={`brand-logo ${className}`.trim()} src={assetUrl(source)} alt={alt} loading={loading} decoding={decoding} {...props}/>;
}
