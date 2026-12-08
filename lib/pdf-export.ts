import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { formatDhaka } from "@/lib/datetime";

export interface PdfReportMetadataItem {
  label: string;
  value: string;
}

export interface PdfReportColumn {
  header: string;
  width: number;
}

export interface PdfReportOptions {
  title: string;
  subtitle?: string;
  metadata?: PdfReportMetadataItem[];
  columns: PdfReportColumn[];
  rows: string[][];
  footerNote?: string;
}

const PAGE_WIDTH = 595.28; // A4 portrait width (pt)
const PAGE_HEIGHT = 841.89; // A4 portrait height (pt)
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_LIMIT = 52;
const TABLE_HEADER_HEIGHT = 22;
const DATA_ROW_HEIGHT = 19;

const COLOR_NAVY = rgb(0.08, 0.24, 0.45);
const COLOR_SLATE = rgb(0.12, 0.16, 0.23);
const COLOR_TEXT = rgb(0.1, 0.13, 0.18);
const COLOR_MUTED = rgb(0.39, 0.45, 0.53);
const COLOR_LIGHT_BG = rgb(0.96, 0.97, 0.99);
const COLOR_ALT_ROW = rgb(0.97, 0.98, 0.99);
const COLOR_BORDER = rgb(0.84, 0.87, 0.91);
const COLOR_WHITE = rgb(1, 1, 1);

/**
 * Normalizes strings into printable ASCII safe for pdf-lib's StandardFonts WinAnsi encoding.
 */
export function sanitizePdfText(
  value: string | number | null | undefined
): string {
  if (value === null || value === undefined) {
    return "";
  }

  const normalized = String(value)
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[\r\n\t]+/g, " ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return normalized;
}

function truncateTextToWidth(
  rawText: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string {
  const safe = sanitizePdfText(rawText);
  if (!safe || maxWidth <= 4) {
    return "";
  }

  if (font.widthOfTextAtSize(safe, fontSize) <= maxWidth) {
    return safe;
  }

  const ellipsis = "...";
  const ellipsisWidth = font.widthOfTextAtSize(ellipsis, fontSize);
  if (ellipsisWidth >= maxWidth) {
    return "";
  }

  let end = safe.length;
  while (end > 0) {
    const candidate = safe.slice(0, end).trimEnd() + ellipsis;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      return candidate;
    }
    end--;
  }

  return ellipsis;
}

/**
 * Builds an A4 multi-page PDF academic report with branded header, metadata block,
 * repeated table headers on pagination, and Asia/Dhaka generation timestamp.
 */
export async function buildPdfReport(
  options: PdfReportOptions
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const safeTitle = sanitizePdfText(options.title) || "RUET ELMS Report";
  const safeSubtitle = sanitizePdfText(options.subtitle);
  const generatedLabel = sanitizePdfText(
    `Generated: ${formatDhaka(new Date(), "full")} (Asia/Dhaka)`
  );
  const footerNote =
    sanitizePdfText(options.footerNote) ||
    "RUET ELMS - Official Academic Report";

  const columns =
    options.columns.length > 0
      ? options.columns
      : [{ header: "Item", width: CONTENT_WIDTH }];
  const totalWeight = columns.reduce(
    (sum, col) => sum + (col.width > 0 ? col.width : 1),
    0
  );
  const colWidths = columns.map(
    (col) => ((col.width > 0 ? col.width : 1) / totalWeight) * CONTENT_WIDTH
  );

  const drawTableHeader = (page: PDFPage, topY: number): number => {
    page.drawRectangle({
      x: MARGIN,
      y: topY - TABLE_HEADER_HEIGHT,
      width: CONTENT_WIDTH,
      height: TABLE_HEADER_HEIGHT,
      color: COLOR_SLATE,
    });

    let x = MARGIN;
    for (let i = 0; i < columns.length; i++) {
      const colWidth = colWidths[i];
      const text = truncateTextToWidth(
        columns[i].header,
        fontBold,
        8.5,
        colWidth - 10
      );
      page.drawText(text, {
        x: x + 5,
        y: topY - 14.5,
        size: 8.5,
        font: fontBold,
        color: COLOR_WHITE,
      });
      x += colWidth;
    }

    return topY - TABLE_HEADER_HEIGHT;
  };

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = PAGE_HEIGHT - MARGIN;

  // Branded Header Banner
  const bannerHeight = 46;
  page.drawRectangle({
    x: MARGIN,
    y: cursorY - bannerHeight,
    width: CONTENT_WIDTH,
    height: bannerHeight,
    color: COLOR_NAVY,
  });

  page.drawText("RUET ELMS", {
    x: MARGIN + 12,
    y: cursorY - 15,
    size: 8.5,
    font: fontBold,
    color: rgb(0.78, 0.87, 0.98),
  });

  const genWidth = fontRegular.widthOfTextAtSize(generatedLabel, 8);
  page.drawText(generatedLabel, {
    x: PAGE_WIDTH - MARGIN - 12 - genWidth,
    y: cursorY - 15,
    size: 8,
    font: fontRegular,
    color: rgb(0.85, 0.91, 0.98),
  });

  const titleText = truncateTextToWidth(
    safeTitle,
    fontBold,
    13.5,
    CONTENT_WIDTH - 24
  );
  page.drawText(titleText, {
    x: MARGIN + 12,
    y: cursorY - 35,
    size: 13.5,
    font: fontBold,
    color: COLOR_WHITE,
  });

  cursorY -= bannerHeight + 10;

  if (safeSubtitle) {
    const subtitleText = truncateTextToWidth(
      safeSubtitle,
      fontRegular,
      9.5,
      CONTENT_WIDTH
    );
    page.drawText(subtitleText, {
      x: MARGIN,
      y: cursorY - 10,
      size: 9.5,
      font: fontRegular,
      color: COLOR_MUTED,
    });
    cursorY -= 20;
  }

  // Optional 2-column Metadata Summary Box
  const metadata = (options.metadata ?? []).filter(
    (m) => sanitizePdfText(m.label) || sanitizePdfText(m.value)
  );
  if (metadata.length > 0) {
    const metaRows = Math.ceil(metadata.length / 2);
    const boxHeight = metaRows * 16 + 12;
    page.drawRectangle({
      x: MARGIN,
      y: cursorY - boxHeight,
      width: CONTENT_WIDTH,
      height: boxHeight,
      color: COLOR_LIGHT_BG,
      borderColor: COLOR_BORDER,
      borderWidth: 0.75,
    });

    const halfWidth = (CONTENT_WIDTH - 24) / 2;
    for (let i = 0; i < metadata.length; i++) {
      const colIdx = i % 2;
      const rowIdx = Math.floor(i / 2);
      const cellX = MARGIN + 10 + colIdx * (halfWidth + 8);
      const cellY = cursorY - 15 - rowIdx * 16;

      const labelText = sanitizePdfText(metadata[i].label) + ": ";
      const labelWidth = fontBold.widthOfTextAtSize(labelText, 8.5);
      page.drawText(truncateTextToWidth(labelText, fontBold, 8.5, halfWidth * 0.45), {
        x: cellX,
        y: cellY,
        size: 8.5,
        font: fontBold,
        color: COLOR_TEXT,
      });

      const availableValueWidth = Math.max(20, halfWidth - labelWidth);
      page.drawText(
        truncateTextToWidth(
          metadata[i].value,
          fontRegular,
          8.5,
          availableValueWidth
        ),
        {
          x: cellX + Math.min(labelWidth, halfWidth * 0.45),
          y: cellY,
          size: 8.5,
          font: fontRegular,
          color: COLOR_MUTED,
        }
      );
    }

    cursorY -= boxHeight + 12;
  }

  cursorY = drawTableHeader(page, cursorY);

  if (options.rows.length === 0) {
    const emptyHeight = 26;
    page.drawRectangle({
      x: MARGIN,
      y: cursorY - emptyHeight,
      width: CONTENT_WIDTH,
      height: emptyHeight,
      color: COLOR_WHITE,
      borderColor: COLOR_BORDER,
      borderWidth: 0.5,
    });
    page.drawText("No records available.", {
      x: MARGIN + 8,
      y: cursorY - 17,
      size: 9,
      font: fontRegular,
      color: COLOR_MUTED,
    });
  } else {
    for (let r = 0; r < options.rows.length; r++) {
      if (cursorY - DATA_ROW_HEIGHT < FOOTER_LIMIT) {
        page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        cursorY = PAGE_HEIGHT - MARGIN;

        const contText = truncateTextToWidth(
          `RUET ELMS - ${safeTitle} (Continued)`,
          fontBold,
          9.5,
          CONTENT_WIDTH
        );
        page.drawText(contText, {
          x: MARGIN,
          y: cursorY - 10,
          size: 9.5,
          font: fontBold,
          color: COLOR_NAVY,
        });
        cursorY -= 20;
        cursorY = drawTableHeader(page, cursorY);
      }

      const row = options.rows[r];
      page.drawRectangle({
        x: MARGIN,
        y: cursorY - DATA_ROW_HEIGHT,
        width: CONTENT_WIDTH,
        height: DATA_ROW_HEIGHT,
        color: r % 2 === 1 ? COLOR_ALT_ROW : COLOR_WHITE,
        borderColor: COLOR_BORDER,
        borderWidth: 0.4,
      });

      let x = MARGIN;
      for (let c = 0; c < columns.length; c++) {
        const colWidth = colWidths[c];
        const cellText = truncateTextToWidth(
          row[c] ?? "",
          fontRegular,
          8.5,
          colWidth - 10
        );
        page.drawText(cellText, {
          x: x + 5,
          y: cursorY - 13,
          size: 8.5,
          font: fontRegular,
          color: COLOR_TEXT,
        });
        x += colWidth;
      }

      cursorY -= DATA_ROW_HEIGHT;
    }
  }

  // Page Footer Pass
  const pages = pdfDoc.getPages();
  const totalPages = pages.length;
  for (let idx = 0; idx < totalPages; idx++) {
    const p = pages[idx];
    p.drawLine({
      start: { x: MARGIN, y: 38 },
      end: { x: PAGE_WIDTH - MARGIN, y: 38 },
      thickness: 0.6,
      color: COLOR_BORDER,
    });
    p.drawText(truncateTextToWidth(footerNote, fontRegular, 8, CONTENT_WIDTH - 90), {
      x: MARGIN,
      y: 24,
      size: 8,
      font: fontRegular,
      color: COLOR_MUTED,
    });
    const pageLabel = `Page ${idx + 1} of ${totalPages}`;
    const pageLabelWidth = fontRegular.widthOfTextAtSize(pageLabel, 8);
    p.drawText(pageLabel, {
      x: PAGE_WIDTH - MARGIN - pageLabelWidth,
      y: 24,
      size: 8,
      font: fontRegular,
      color: COLOR_MUTED,
    });
  }

  return pdfDoc.save();
}

/**
 * Wraps generated PDF bytes in an HTTP attachment response with safe filename headers.
 */
export function createPdfDownloadResponse(
  pdfBytes: Uint8Array,
  filename: string
): Response {
  const safeFilename =
    filename.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_+/g, "_") ||
    "report.pdf";
  const finalFilename = safeFilename.toLowerCase().endsWith(".pdf")
    ? safeFilename
    : `${safeFilename}.pdf`;

  return new Response(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${finalFilename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
