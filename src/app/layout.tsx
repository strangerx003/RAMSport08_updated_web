import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Toaster } from "sonner";
import { assetUrl } from "@/lib/cdn";
import { TooltipProvider } from "@/components/ui/tooltip";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "RAMSport — RAMS engineering workbench",
  description: "Reliability, availability, maintainability and safety workbench for RBD and FTA analysis",
  applicationName: "RAMSport",
  icons: {
    icon: [
      { url: assetUrl("/website/assets/img/favicon.svg"), type: "image/svg+xml" },
      { url: assetUrl("/website/assets/img/logo-192.png"), type: "image/png", sizes: "192x192" },
    ],
    apple: assetUrl("/website/assets/img/logo-192.png"),
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#071526",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const theme = (await cookies()).get("ramsport-theme")?.value === "dark" ? "dark" : "light";
  return (
    <html lang="en" data-theme={theme}>
      <body>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster
          position="top-center"
          theme={theme}
          closeButton
          toastOptions={{ className: "ramsport-toast" }}
        />
      </body>
    </html>
  );
}
