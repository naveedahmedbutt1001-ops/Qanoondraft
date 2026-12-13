import type { DocumentModel } from "../types";

/**
 * One HTML rendering is used for the on-screen preview, the print view and
 * the PDF (Chromium prints it to a real, text-based PDF with shaped Urdu).
 */

export interface FontSource {
  family: string;
  /** base64-encoded TTF/OTF (PDF/server rendering) */
  base64?: string;
  /** absolute URL to the font file (browser preview) */
  url?: string;
}

export interface HtmlOptions {
  urduFont?: FontSource;
  latinFont?: FontSource;
  /** For browser preview, omit @page and running footer */
  forScreen?: boolean;
}

export const DEFAULT_URDU_FONT = "Noto Nastaliq Urdu";
export const DEFAULT_LATIN_FONT = "Noto Serif";

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
   .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const fontFace = (f?: FontSource) =>
  f?.base64 ? `@font-face{font-family:"${f.family}";src:url(data:font/ttf;base64,${f.base64}) format("truetype");}`
  : f?.url ? `@font-face{font-family:"${f.family}";src:url("${encodeURI(f.url)}") format("truetype");}` : "";

/** Multi-line user text keeps its line breaks. */
const para = (t: string) => escapeHtml(t).replace(/\n/g, "<br>");

export function renderHtml(doc: DocumentModel, opts: HtmlOptions = {}): string {
  const ur = doc.lang === "ur";
  const urdu = opts.urduFont ?? { family: DEFAULT_URDU_FONT };
  const latin = opts.latinFont ?? { family: DEFAULT_LATIN_FONT };
  const family = ur
    ? `"${urdu.family}", "Noto Naskh Arabic", "DejaVu Sans", serif`
    : `"${latin.family}", "Times New Roman", serif`;

  const body = doc.blocks.map((b) => {
    switch (b.kind) {
      case "title": return `<h1>${para(b.text)}</h1>`;
      case "heading": return `<p class="heading">${para(b.text)}</p>`;
      case "signature_block":
      case "witness_block": return `<div class="sig">${para(b.text)}</div>`;
      case "note": return `<p class="note">${para(b.text)}</p>`;
      default:
        return b.number !== undefined
          ? `<div class="clause"><span class="num">${ur ? toUrduNum(b.number) : b.number}.</span><p>${para(b.text)}</p></div>`
          : `<p class="${b.kind}">${para(b.text)}</p>`;
    }
  }).join("\n");

  return `<!DOCTYPE html>
<html lang="${doc.lang}" dir="${doc.dir}">
<head><meta charset="utf-8"><title>${escapeHtml(doc.title)}</title>
<style>
${fontFace(urdu)}${fontFace(latin)}
${opts.forScreen ? "" : "@page{size:A4;margin:25mm 22mm 22mm 22mm;}"}
html{font-family:${family};color:#111;}
body{margin:${opts.forScreen ? "28px 36px" : "0"};font-size:${ur ? "14pt" : "12pt"};line-height:${ur ? "2.1" : "1.55"};text-align:justify;}
h1{font-size:${ur ? "20pt" : "16pt"};text-align:center;text-transform:${ur ? "none" : "uppercase"};letter-spacing:${ur ? "0" : ".06em"};margin:0 0 1.2em;}
p{margin:0 0 .8em;}
.clause{display:flex;gap:.6em;margin:0 0 .8em;page-break-inside:avoid;}
.clause .num{flex:0 0 auto;font-weight:600;min-width:1.6em;}
.clause p{margin:0;flex:1;}
.sig{white-space:normal;margin:2.2em 0 0;padding-top:.4em;page-break-inside:avoid;}
.note{font-size:.85em;color:#444;}
.heading{text-align:center;font-weight:700;margin:0 0 1em;}
.watermark{position:fixed;top:45%;left:-10%;width:120%;text-align:center;transform:rotate(-30deg);
  font-size:${ur ? "26pt" : "30pt"};color:rgba(200,0,0,.16);font-weight:700;pointer-events:none;z-index:0;}
.footer-note{margin-top:2.5em;border-top:1px solid #bbb;padding-top:.5em;font-size:.75em;color:#555;text-align:start;}
</style></head>
<body>
${doc.watermark ? `<div class="watermark">${escapeHtml(doc.watermark)}</div>` : ""}
${body}
<div class="footer-note">${escapeHtml(doc.footerNote)}<br>
<span dir="ltr">Template v${doc.meta.versionNumber} · ${doc.meta.versionId.slice(0, 8)}</span></div>
</body></html>`;
}

const toUrduNum = (n: number) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]);
