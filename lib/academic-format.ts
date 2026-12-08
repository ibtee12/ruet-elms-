export const YEAR_OPTIONS = [
  { value: 1, label: "1st Year" },
  { value: 2, label: "2nd Year" },
  { value: 3, label: "3rd Year" },
  { value: 4, label: "4th Year" },
] as const;

export const SEMESTER_OPTIONS = [
  { value: 1, label: "Odd Semester" },
  { value: 2, label: "Even Semester" },
] as const;

const YEAR_LABELS: Record<number, string> = {
  1: "1st Year",
  2: "2nd Year",
  3: "3rd Year",
  4: "4th Year",
};

const SEMESTER_LABELS: Record<number, string> = {
  1: "Odd Semester",
  2: "Even Semester",
};

/**
 * Formats an academic year number (1-4) into RUET's convention ("1st Year" - "4th Year").
 */
export function formatYear(level: number): string {
  return YEAR_LABELS[level] ?? `Year ${level}`;
}

/**
 * Formats an academic semester number (1-2) into RUET's convention ("Odd Semester" / "Even Semester").
 */
export function formatSemester(term: number): string {
  return SEMESTER_LABELS[term] ?? `Semester ${term}`;
}

/**
 * Formats year and semester together (e.g. (3, 2) -> "3rd Year Even Semester").
 */
export function formatYearSemester(level: number, term: number): string {
  return `${formatYear(level)} ${formatSemester(term)}`;
}

/**
 * Formats a student cohort series string without duplicating the word "Series".
 */
export function formatSeries(batch: string): string {
  const trimmed = batch.trim();
  if (!trimmed) {
    return "";
  }
  if (/\bseries\b/i.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed} Series`;
}
