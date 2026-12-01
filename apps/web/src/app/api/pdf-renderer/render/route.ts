import chromium from "@sparticuz/chromium";
import puppeteer, { type Browser } from "puppeteer-core";
import { authorized, reportURL } from "@/lib/pdf-policy";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const token = process.env.PDF_RENDERER_TOKEN || "";
  if (!token)
    return new Response("PDF renderer is not configured", { status: 503 });
  if (!authorized(request.headers.get("authorization"), token))
    return new Response("Forbidden", { status: 403 });

  const origin = process.env.REPORT_WEB_ORIGIN;
  const api = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!origin || !api)
    return new Response("PDF origins are not configured", { status: 503 });
  let url: URL;
  try {
    const body = await request.text();
    if (body.length > 2048) throw new Error("Payload too large");
    url = reportURL(JSON.parse(body).url, origin);
  } catch {
    return new Response("Invalid report URL", { status: 400 });
  }

  let browser: Browser | undefined;
  try {
    const snapshotPath = `/api/v1/reports/${url.searchParams.get("snapshot")}`;
    const response = await fetch(new URL(snapshotPath, api), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok)
      return new Response("Report unavailable or expired", {
        status: response.status === 410 ? 410 : 404,
      });
    const snapshot = await response.text();
    if (JSON.parse(snapshot).profile.ticker !== url.pathname.split("/").at(-1))
      return new Response("Report does not match ticker", { status: 400 });

    chromium.setGraphicsMode = false;
    browser = await puppeteer.launch({
      executablePath:
        process.env.CHROME_PATH || (await chromium.executablePath()),
      args: await puppeteer.defaultArgs({ args: chromium.args, headless: "shell" }),
      headless: "shell",
      defaultViewport: { width: 1000, height: 1200, deviceScaleFactor: 1 },
      timeout: 20000,
    });
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on("request", (intercepted) => {
      const target = new URL(intercepted.url());
      // Only this immutable snapshot can reach the API. Render with the same
      // bytes fetched above, even when requests land on separate instances.
      if (
        intercepted.method() === "GET" &&
        target.origin === new URL(api).origin &&
        target.pathname === snapshotPath
      ) {
        void intercepted
          .respond({
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Access-Control-Allow-Origin": url.origin,
            },
            body: snapshot,
          })
          .catch(() => {});
      } else if (
        intercepted.method() === "GET" &&
        target.origin === url.origin &&
        (target.href === url.href ||
          target.pathname.startsWith("/_next/") ||
          target.pathname === "/icon.svg")
      ) {
        void intercepted.continue().catch(() => {});
      } else {
        void intercepted.abort().catch(() => {});
      }
    });
    await page.emulateMediaType("print");
    const navigation = await page.goto(url.href, {
      waitUntil: "networkidle0",
      timeout: 30000,
    });
    if (!navigation?.ok()) throw new Error("Report page unavailable");
    await page.waitForFunction(() => window.__REPORT_READY__ === true, {
      timeout: 25000,
    });
    await page.evaluate(() => document.fonts.ready);
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate:
        '<div style="font:8px Arial;width:100%;padding:0 38px;color:#65706b;display:flex;justify-content:space-between"><span>Linvest · KNOWLEDGE &amp; LOGIC INVEST</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
      margin: { top: "12mm", right: "12mm", bottom: "17mm", left: "12mm" },
      timeout: 15000,
    });
    if (pdf.byteLength > 4 * 1024 * 1024)
      return new Response("PDF exceeds download limit", { status: 413 });
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(
      "PDF rendering failed",
      error instanceof Error ? error.name : "UnknownError",
    );
    return new Response("PDF rendering failed", { status: 503 });
  } finally {
    await browser?.close().catch(() => {});
  }
}
