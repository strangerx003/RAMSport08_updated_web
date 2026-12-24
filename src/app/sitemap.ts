import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_APP_URL;
  if (process.env.NODE_ENV === "production" && !base) throw new Error("NEXT_PUBLIC_APP_URL is required in production");
  return ["", "/privacy", "/terms", "/website/capabilities.html"].map(path => ({ url: `${base || "http://localhost:3000"}${path}`, changeFrequency: "monthly" as const, priority: path === "" ? 1 : 0.6 }));
}
