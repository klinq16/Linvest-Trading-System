import http from "node:http";
import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { reportURL } from "./policy.mjs";

const origin = process.env.REPORT_ORIGIN || "http://127.0.0.1:3000";
const apiOrigin = process.env.API_ORIGIN || "http://127.0.0.1:8100";
const internalAPI = process.env.INTERNAL_API_ORIGIN || apiOrigin;
const token = process.env.PDF_RENDERER_TOKEN || "";
if (process.env.NODE_ENV === "production" && !token) throw new Error("PDF_RENDERER_TOKEN is required in production");
const chrome = process.env.CHROME_PATH || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/chromium"].find(existsSync);
if (!chrome) throw new Error("Set CHROME_PATH to an installed Chrome/Chromium executable");
let busy = false;
http.createServer(async (req, res) => {
  const reply = (status, text) => { res.writeHead(status, {"Content-Type": "text/plain"}); res.end(text); };
  if (req.url === "/health" && req.method === "GET") return reply(200, "ok");
  if (req.url !== "/render" || req.method !== "POST") return reply(404, "Not found");
  if (token ? req.headers.authorization !== `Bearer ${token}` : !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) return reply(403, "Forbidden");
  if (busy) return reply(429, "Renderer busy; retry shortly");
  busy = true;
  let browser;
  try {
    let body = "";
    for await (const chunk of req) {
      body += chunk.toString();
      if (body.length > 2048) throw new Error("Payload too large");
    }
    let url;
    try { url = reportURL(JSON.parse(body).url, origin); }
    catch { return reply(400, "Invalid report URL"); }
    browser = await puppeteer.launch({executablePath: chrome, headless: true, args: process.env.CHROME_NO_SANDBOX === "1" ? ["--no-sandbox", "--disable-dev-shm-usage"] : []});
    const page = await browser.newPage();
    await page.setViewport({width: 1000, height: 1200, deviceScaleFactor: 1});
    await page.setRequestInterception(true);
    page.on("request", async request => {
      // Containers load the public web bundle, but snapshot GETs use the private API.
      // Only the exact immutable snapshot requested for this render is proxied.
      const target = new URL(request.url());
      const snapshotID = new URL(url).searchParams.get("snapshot");
      if (target.origin === new URL(apiOrigin).origin && target.pathname === `/api/v1/reports/${snapshotID}` && request.method() === "GET") {
        try {
          const response = await fetch(new URL(target.pathname, internalAPI), {signal: AbortSignal.timeout(15000)});
          return request.respond({status: response.status, headers: {"Content-Type": "application/json", "Access-Control-Allow-Origin": new URL(origin).origin}, body: await response.text()});
        } catch { return request.abort(); }
      }
      let allowed = false;
      try { allowed = [new URL(origin).origin, new URL(apiOrigin).origin].includes(new URL(request.url()).origin); } catch {}
      if (allowed) request.continue(); else request.abort();
    });
    await page.emulateMediaType("print");
    await page.goto(url, {waitUntil: "networkidle0", timeout: 60000});
    await page.waitForFunction(() => window.__REPORT_READY__ === true, {timeout: 30000});
    await page.evaluate(() => document.fonts.ready);
    const pdf = await page.pdf({format: "A4", printBackground: true, displayHeaderFooter: true,
      headerTemplate: "<span></span>", footerTemplate: '<div style="font:8px Arial;width:100%;padding:0 38px;color:#65706b;display:flex;justify-content:space-between"><span>Linvest · KNOWLEDGE &amp; LOGIC INVEST</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
      margin: {top: "12mm", right: "12mm", bottom: "17mm", left: "12mm"}});
    res.writeHead(200, {"Content-Type": "application/pdf", "Cache-Control": "no-store"});
    res.end(Buffer.from(pdf));
  } catch {
    if (!res.headersSent) reply(503, "PDF rendering failed");
  } finally {
    if (browser) await browser.close().catch(() => {});
    busy = false;
  }
}).listen(Number(process.env.PORT || 8101), process.env.HOST || "127.0.0.1", () => console.log("PDF renderer ready"));
