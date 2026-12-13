import "server-only";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { env } from "@/lib/env";
import { GotenbergPdfEngine, PlaywrightPdfEngine, type PdfEngine } from "@/lib/engine/render/pdf";
import type { HtmlOptions } from "@/lib/engine/render/html";
import type { DocxOptions } from "@/lib/engine/render/docx";
import { logger } from "@/lib/logger";

/** Fonts are read once per server instance and inlined/embedded in outputs. */
let fonts: Promise<{ html: HtmlOptions; docx: DocxOptions }> | undefined;

export function renderFonts() {
  fonts ??= (async () => {
    const e = env();
    const read = async (p: string) => {
      try { return await readFile(resolve(process.cwd(), p)); }
      catch { logger.warn("fonts.missing", { path: p }); return undefined; }
    };
    const [urdu, latin] = await Promise.all([read(e.URDU_FONT_PATH), read(e.LATIN_FONT_PATH)]);
    return {
      html: {
        urduFont: { family: "Noto Nastaliq Urdu", base64: urdu?.toString("base64") },
        latinFont: { family: "Noto Serif", base64: latin?.toString("base64") },
      },
      docx: { urduFont: { family: "Noto Nastaliq Urdu", data: urdu ? new Uint8Array(urdu) : undefined }, latinFont: { family: "Noto Serif" } },
    };
  })();
  return fonts;
}

let engine: PdfEngine | undefined;

/** PDF engine per PDF_ENGINE: Gotenberg service (recommended) or a local Chromium. */
export async function pdfEngine(): Promise<PdfEngine> {
  if (engine) return engine;
  const e = env();
  if (e.PDF_ENGINE === "gotenberg") {
    if (!e.GOTENBERG_URL) throw new Error("GOTENBERG_URL is not set");
    // GOTENBERG_AUTH may be "user:password" (basic auth) or a full Authorization header value.
    const a = e.GOTENBERG_AUTH?.trim();
    const header = a && !/\s/.test(a) && a.includes(":") ? `Basic ${Buffer.from(a).toString("base64")}` : a || undefined;
    engine = new GotenbergPdfEngine(e.GOTENBERG_URL, header);
  } else {
    const { chromium } = await import("playwright-core");
    engine = new PlaywrightPdfEngine(chromium as never, process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  }
  return engine;
}
