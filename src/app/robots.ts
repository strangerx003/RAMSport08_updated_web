import type { MetadataRoute } from "next";

const PRIVATE_PATHS = [
  "/api/",
  "/dashboard",
  "/admin",
  "/tracker",
  "/files",
  "/data-register",
  "/weibull",
  "/mil-std-217f",
  "/fmeca",
  "/lcc-pm",
  "/lcc-cm",
  "/spare-parts",
  "/rbd",
  "/fta",
  "/compliance",
  "/billing",
  "/settings",
  "/profile",
  "/login",
];

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL;
  if (process.env.NODE_ENV === "production" && !base) throw new Error("NEXT_PUBLIC_APP_URL is required in production");
  const origin = base || "http://localhost:3000";
  return { rules: [{ userAgent: "*", allow: "/", disallow: PRIVATE_PATHS }], sitemap: `${origin}/sitemap.xml` };
}
