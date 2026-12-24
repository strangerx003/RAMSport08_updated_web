"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { capturePageView, initPostHog } from "@/lib/posthog-client";

/** Mounts the opt-in PostHog client once and records sanitised route views. */
export default function PostHogProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    initPostHog();
  }, []);

  useEffect(() => {
    if (pathname) capturePageView(pathname);
  }, [pathname]);

  return <>{children}</>;
}
