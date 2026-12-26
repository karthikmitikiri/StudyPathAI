export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const pad2 = (value: number) => String(value).padStart(2, '0');

/** Formats a Date as YYYY-MM-DD using the local timezone (avoids UTC off-by-one bugs). */
export const formatDateLocal = (date: Date): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

/** Parses a YYYY-MM-DD string as a local date. Returns null when invalid. */
export const parseDateLocal = (value: string | null | undefined): Date | null => {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
};

export const addDays = (date: Date, days: number): Date => {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
};

export const getWeekdayName = (date: Date): string => WEEKDAY_NAMES[date.getDay()];

export const isValidDateString = (value: unknown): value is string =>
  typeof value === 'string' && parseDateLocal(value) !== null;

/** Returns the Monday (local midnight) of the week containing the given date. */
export const getMonday = (date: Date): Date => {
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
};

/** Difference in whole calendar days between two local YYYY-MM-DD dates. */
export const diffInDays = (from: string, to: string): number => {
  const fromDate = parseDateLocal(from);
  const toDate = parseDateLocal(to);
  if (!fromDate || !toDate) return 0;
  const msPerDay = 24 * 60 * 60 * 1000;
  // Use UTC projections of the local calendar dates to avoid DST hour drift.
  const fromUtc = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  const toUtc = Date.UTC(toDate.getFullYear(), toDate.getMonth(), toDate.getDate());
  return Math.round((toUtc - fromUtc) / msPerDay);
};
