import { describe, it, expect } from "vitest";
import {
  YEAR_OPTIONS,
  SEMESTER_OPTIONS,
  formatYear,
  formatSemester,
  formatYearSemester,
  formatSeries,
} from "@/lib/academic-format";

describe("RUET Academic Terminology Formatters", () => {
  it("exports YEAR_OPTIONS and SEMESTER_OPTIONS matching RUET conventions", () => {
    expect(YEAR_OPTIONS).toEqual([
      { value: 1, label: "1st Year" },
      { value: 2, label: "2nd Year" },
      { value: 3, label: "3rd Year" },
      { value: 4, label: "4th Year" },
    ]);

    expect(SEMESTER_OPTIONS).toEqual([
      { value: 1, label: "Odd Semester" },
      { value: 2, label: "Even Semester" },
    ]);
  });

  it("formats year numbers cleanly", () => {
    expect(formatYear(1)).toBe("1st Year");
    expect(formatYear(2)).toBe("2nd Year");
    expect(formatYear(3)).toBe("3rd Year");
    expect(formatYear(4)).toBe("4th Year");
    expect(formatYear(5)).toBe("Year 5");
  });

  it("formats semester numbers as Odd or Even Semester", () => {
    expect(formatSemester(1)).toBe("Odd Semester");
    expect(formatSemester(2)).toBe("Even Semester");
    expect(formatSemester(3)).toBe("Semester 3");
  });

  it("combines year and semester cleanly with formatYearSemester", () => {
    expect(formatYearSemester(1, 1)).toBe("1st Year Odd Semester");
    expect(formatYearSemester(3, 2)).toBe("3rd Year Even Semester");
    expect(formatYearSemester(4, 1)).toBe("4th Year Odd Semester");
    expect(formatYearSemester(4, 2)).toBe("4th Year Even Semester");
  });

  it("formats student series without duplicating the word Series", () => {
    expect(formatSeries("22")).toBe("22 Series");
    expect(formatSeries(" 2022 ")).toBe("2022 Series");
    expect(formatSeries("22 Series")).toBe("22 Series");
    expect(formatSeries("22 series")).toBe("22 series");
    expect(formatSeries("   ")).toBe("");
  });
});
