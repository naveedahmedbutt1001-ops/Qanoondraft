import type { DocumentModel } from "../types";
import { renderHtml, type HtmlOptions } from "./html";

/**
 * PDF rendering through headless Chromium.
 *
 * Why Chromium and not a pure-JS PDF library: Urdu (Nastaliq) needs full
 * OpenType shaping (HarfBuzz) and the Unicode bidi algorithm. Low-level
 * libraries such as pdf-lib or PDFKit draw glyphs unshaped, so Urdu comes out
 * as disconnected, reversed letters. Chromium shapes text correctly and emits
 * a real text PDF (selectable, searchable) with the font embedded.
 *
 * The browser is behind an interface so production can use any of:
 *   - PlaywrightPdfEngine  (a long-running Node worker / container)
 *   - GotenbergPdfEngine   (self-hosted Gotenberg service; see docs)
 */
export interface PdfEngine {
  htmlToPdf(html: string, opts: { footerLabel: string; rtl: boolean }): Promise<Uint8Array>;
}

export async function renderPdf(doc: DocumentModel, engine: PdfEngine, html: HtmlOptions = {}): Promise<Uint8Array> {
  const page = doc.lang === "ur" ? "صفحہ" : "Page";
  return engine.htmlToPdf(renderHtml(doc, html), { footerLabel: page, rtl: doc.dir === "rtl" });
}

/** Chromium's running footer: page numbers on every page. */
export function footerTemplate(label: string, rtl: boolean) {
  return `<div dir="${rtl ? "rtl" : "ltr"}" style="width:100%;font-size:8pt;color:#666;text-align:center;font-family:sans-serif;">
${label} <span class="pageNumber"></span> / <span class="totalPages"></span></div>`;
}

type ChromiumLike = {
  launch(opts?: Record<string, unknown>): Promise<{
    newPage(): Promise<{
      setContent(html: string, o?: Record<string, unknown>): Promise<void>;
      pdf(o: Record<string, unknown>): Promise<Uint8Array>;
      close(): Promise<void>;
    }>;
    close(): Promise<void>;
  }>;
};

export class PlaywrightPdfEngine implements PdfEngine {
  private browser?: Awaited<ReturnType<ChromiumLike["launch"]>>;
  constructor(private chromium: ChromiumLike, private launchOpts: Record<string, unknown> = {}) {}

  async htmlToPdf(html: string, { footerLabel, rtl }: { footerLabel: string; rtl: boolean }) {
    this.browser ??= await this.chromium.launch({ headless: true, ...this.launchOpts });
    const page = await this.browser.newPage();
    try {
      // No network: the HTML is self-contained, fonts are inlined.
      await page.setContent(html, { waitUntil: "load" });
      return await page.pdf({
        format: "A4",
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: true,
        headerTemplate: "<div></div>",
        footerTemplate: footerTemplate(footerLabel, rtl),
      });
    } finally {
      await page.close();
    }
  }
  async close() { await this.browser?.close(); this.browser = undefined; }
}

/** Gotenberg (https://gotenberg.dev) Chromium HTML route. */
export class GotenbergPdfEngine implements PdfEngine {
  constructor(private baseUrl: string, private authHeader?: string) {}
  async htmlToPdf(html: string, { footerLabel, rtl }: { footerLabel: string; rtl: boolean }) {
    const form = new FormData();
    form.append("files", new Blob([html], { type: "text/html" }), "index.html");
    form.append("files", new Blob([`<html><body>${footerTemplate(footerLabel, rtl)}</body></html>`], { type: "text/html" }), "footer.html");
    form.append("preferCssPageSize", "true");
    form.append("printBackground", "true");
    const res = await fetch(`${this.baseUrl}/forms/chromium/convert/html`, {
      method: "POST", body: form,
      headers: this.authHeader ? { Authorization: this.authHeader } : undefined,
    });
    if (!res.ok) throw new Error(`Gotenberg ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
}
