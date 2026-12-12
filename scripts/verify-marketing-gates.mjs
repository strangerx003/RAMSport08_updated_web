import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const server = createServer(async (request, response) => {
  try {
    const path = resolve("public", `.${decodeURIComponent(request.url || "/")}`);
    const body = await readFile(path);
    response.setHeader("Content-Type", path.endsWith(".css") ? "text/css" : path.endsWith(".js") ? "text/javascript" : path.endsWith(".svg") ? "image/svg+xml" : path.endsWith(".html") ? "text/html" : "application/octet-stream");
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolveListen => server.listen(0, "127.0.0.1", resolveListen));

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${server.address().port}/website/marketing-index.html`);
  const faultTree = page.locator('svg[aria-labelledby="fta-title fta-desc"]');
  const paths = await faultTree.locator(".gate path").evaluateAll(nodes => nodes.map(node => node.getAttribute("d")));
  if (paths.length !== 3 || paths[0] !== paths[1] || paths[0] === paths[2]) throw new Error(`Unexpected fault-tree gate shapes: ${JSON.stringify(paths)}`);
  const mobilePaths = await page.locator('svg[aria-labelledby="fta-title-m fta-desc-m"] .gate path').evaluateAll(nodes => nodes.map(node => node.getAttribute("d")));
  if (mobilePaths.length !== 1 || mobilePaths[0] !== paths[0]) throw new Error("Mobile OR gate does not match desktop OR gate");
  await faultTree.screenshot({ path: resolve("marketing-gates-verified.png") });
  console.log("Verified rendered desktop AND/OR paths and mobile OR path; saved marketing-gates-verified.png");
} finally {
  await browser.close();
  server.close();
}
