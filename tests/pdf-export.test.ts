import { describe, it, expect } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  buildPdfReport,
  createPdfDownloadResponse,
  sanitizePdfText,
} from "@/lib/pdf-export";

describe("T10: PDF Report Generation (pdf-lib)", () => {
  it("builds valid PDF bytes starting with %PDF- and loads cleanly", async () => {
    const bytes = await buildPdfReport({
      title: "CSE 3101 - Academic Grade Report",
      subtitle: "Operating Systems (Odd 2026)",
      metadata: [
        { label: "Student", value: "Anonnoy (2003001)" },
        { label: "Total Score", value: "85 / 100 (85%)" },
      ],
      columns: [
        { header: "Assessment", width: 200 },
        { header: "Status", width: 100 },
        { header: "Marks", width: 80 },
      ],
      rows: [
        ["Lab 1 - Shell", "Graded", "18 / 20"],
        ["Midterm Quiz", "Graded", "27 / 30"],
      ],
      footerNote: "RUET ELMS - Test Footer",
    });

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(500);
    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");

    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBe(1);
  });

  it("handles multi-page row overflow (100 rows) cleanly with repeated headers", async () => {
    const rows = Array.from({ length: 100 }, (_, i) => [
      `2003${String(i + 1).padStart(3, "0")}`,
      `Student Number ${i + 1}`,
      i % 2 === 0 ? "Section A" : "Section B",
      "Graded",
      `${80 + (i % 20)} / 100`,
    ]);

    const bytes = await buildPdfReport({
      title: "CSE 3101 - Large Class Report",
      subtitle: "100 Enrolled Students",
      metadata: [
        { label: "Enrolled", value: "100" },
        { label: "Term", value: "Odd 2026" },
      ],
      columns: [
        { header: "Roll", width: 80 },
        { header: "Name", width: 180 },
        { header: "Section", width: 80 },
        { header: "Status", width: 80 },
        { header: "Score", width: 80 },
      ],
      rows,
    });

    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBeGreaterThan(2);
  });

  it("sanitizes non-ASCII, Bengali Unicode, emoji, smart quotes, and long strings safely without crashing WinAnsi", async () => {
    expect(sanitizePdfText("“CSE — Quiz” • café 🎓 বাংলা")).toBe(
      '"CSE - Quiz" - cafe'
    );

    const veryLong = "A".repeat(300) + " বাংলা " + "🎓".repeat(5);
    const bytes = await buildPdfReport({
      title: "Unicode & Overflow — Safety Check 🎓",
      subtitle: "Smart “quotes” & বাংলা subtext",
      metadata: [
        { label: "Note—Key", value: "বাংলা • value ‘test’" },
        { label: "Long", value: veryLong },
      ],
      columns: [
        { header: "Header — 🎓", width: 120 },
        { header: "Details", width: 280 },
      ],
      rows: [
        ["বাংলা টেক্সট", veryLong],
        ["café résumé", "Line 1\nLine 2\tTab"],
      ],
      footerNote: "Footer — RUET 🎓",
    });

    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBe(1);
  });

  it("renders empty tables and wraps download response headers cleanly", async () => {
    const bytes = await buildPdfReport({
      title: "Empty Report",
      columns: [
        { header: "Course", width: 200 },
        { header: "Enrolled", width: 100 },
      ],
      rows: [],
    });

    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBe(1);

    const response = createPdfDownloadResponse(
      bytes,
      "CSE 3101/Grades Report?.pdf"
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="CSE_3101_Grades_Report_.pdf"'
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
