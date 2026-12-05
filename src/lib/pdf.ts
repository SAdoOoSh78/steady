import "server-only";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import type { ReportRow } from "./report-format";

// Standard PDF fonts only cover WinAnsi; map common Unicode punctuation and drop the rest.
function ascii(s: string): string {
  return s
    .replace(/[–—]/g, "-")
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/→/g, "->")
    .replace(/×/g, "x")
    .replace(/[^\x20-\x7E\u00A0-\u00FF\u2018\u2019\u201C\u201D\u2022\u2026]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = ascii(text).split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) > width && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export async function renderReportPdf(opts: { title: string; subtitle: string; rows: ReportRow[]; disclaimer: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(opts.title);
  doc.setProducer("Steady");
  doc.setCreator("Steady");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89, M = 48;
  const ink = rgb(0.1, 0.1, 0.12), muted = rgb(0.42, 0.42, 0.45), rule = rgb(0.85, 0.85, 0.88);
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;

  const ensure = (h: number) => {
    if (y - h < M) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
  };
  const text = (s: string, x: number, size: number, f = font, color = ink) => page.drawText(ascii(s), { x, y, size, font: f, color });

  text(opts.title, M, 18, bold);
  y -= 22;
  text(opts.subtitle, M, 10, font, muted);
  y -= 24;

  const col1 = 170, col2 = 200;
  let section = "";
  for (const r of opts.rows) {
    if (r.section !== section) {
      section = r.section;
      ensure(34);
      y -= 8;
      text(section, M, 11, bold);
      y -= 6;
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: rule });
      y -= 12;
    }
    const a = wrap(r.measure, font, 9, col1 - 8);
    const b = wrap(r.value, font, 9, col2 - 8);
    const c = wrap(r.previous ?? "", font, 9, W - 2 * M - col1 - col2);
    const lines = Math.max(a.length, b.length, c.length);
    ensure(lines * 12 + 4);
    for (let i = 0; i < lines; i++) {
      if (a[i]) page.drawText(a[i], { x: M, y, size: 9, font, color: muted });
      if (b[i]) page.drawText(b[i], { x: M + col1, y, size: 9, font, color: ink });
      if (c[i]) page.drawText(c[i], { x: M + col1 + col2, y, size: 9, font, color: muted });
      y -= 12;
    }
    y -= 2;
  }

  y -= 12;
  for (const l of wrap(opts.disclaimer, font, 8, W - 2 * M)) {
    ensure(12);
    text(l, M, 8, font, muted);
    y -= 11;
  }

  const pages = doc.getPages();
  pages.forEach((p, i) => p.drawText(`${i + 1} / ${pages.length}`, { x: W - M - 30, y: 24, size: 8, font, color: muted }));
  return doc.save();
}
