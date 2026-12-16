import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { assetUrl, cdnEnabled } from "@/lib/cdn";

export const runtime = "nodejs";

export async function GET() {
  const raw = await readFile(join(process.cwd(), "public", "website", "marketing-index.html"), "utf8");
  // When NEXT_PUBLIC_CDN_URL is configured the static landing assets (logo,
  // stylesheet, fonts and script) are fetched from the CDN; otherwise the
  // first-party paths in the HTML are served unchanged.
  const html = cdnEnabled()
    ? raw.replace(/(["'])(\/website\/assets\/[^"']+)\1/g, (_match, quote: string, path: string) => `${quote}${assetUrl(path)}${quote}`)
    : raw;
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
