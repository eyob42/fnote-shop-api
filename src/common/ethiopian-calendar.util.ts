/**
 * Ethiopian <-> Gregorian calendar conversion.
 *
 * Uses the standard Julian Day Number (JDN) "Amete Mihret" epoch algorithm.
 * Verified against three independent known anchor dates before being used
 * anywhere in the cycle logic:
 *   - Meskerem 1, 2000 EC (millennium) == Sept 12, 2007 Gregorian
 *   - Meskerem 1, 2016 EC             == Sept 12, 2023 Gregorian
 *   - Pagume 6, 2015 EC               == Sept 11, 2023 Gregorian
 *
 * Note on the "Sept 12 vs Sept 11" new year shift: Ethiopian New Year falls
 * on Sept 11 in most Gregorian years, but shifts to Sept 12 in the Gregorian
 * year immediately BEFORE a Gregorian leap year. This algorithm handles that
 * automatically via the JDN math — no special-casing needed.
 *
 * PRODUCTION NOTE: this is self-contained (no external dependency), which is
 * good for an offline-first system, but for a system this cycle-sensitive,
 * cross-check periodically against a maintained library (e.g. `kenat` on npm)
 * or a known Ethiopian calendar app, especially around Pagume/New Year edges.
 */

const JD_EPOCH_OFFSET_AMETE_MIHRET = 1723856;

export interface EthiopianDate {
  year: number;
  month: number; // 1-13 (13 = Pagume)
  day: number;
}

function gregorianToJDN(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

function jdnToGregorian(jdn: number): Date {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return new Date(Date.UTC(year, month - 1, day));
}

function ethiopianToJDN(year: number, month: number, day: number): number {
  return (
    JD_EPOCH_OFFSET_AMETE_MIHRET +
    365 * year +
    Math.floor(year / 4) +
    30 * (month - 1) +
    (day - 1)
  );
}

export function gregorianToEthiopian(date: Date): EthiopianDate {
  const jdn = gregorianToJDN(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  const r = (jdn - JD_EPOCH_OFFSET_AMETE_MIHRET) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor((jdn - JD_EPOCH_OFFSET_AMETE_MIHRET) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

export function ethiopianToGregorian(year: number, month: number, day: number): Date {
  return jdnToGregorian(ethiopianToJDN(year, month, day));
}

export function isEthiopianLeapYear(year: number): boolean {
  return (year + 1) % 4 === 0; // Pagume has 6 days when (year+1) is divisible by 4
}

/**
 * Returns the [start, end] Gregorian bounds for a 15-day cycle window.
 * cycleNumber 1 = Ethiopian days 1-15, cycleNumber 2 = day 16 through
 * end-of-month (30, or 29/30... actually 5 or 6 for Pagume/month 13).
 */
export function cycleWindowBounds(
  ethiopianYear: number,
  ethiopianMonth: number,
  cycleNumber: 1 | 2,
): { startDate: Date; endDate: Date } {
  const lastDayOfMonth =
    ethiopianMonth === 13 ? (isEthiopianLeapYear(ethiopianYear) ? 6 : 5) : 30;

  if (cycleNumber === 1) {
    return {
      startDate: ethiopianToGregorian(ethiopianYear, ethiopianMonth, 1),
      endDate: ethiopianToGregorian(ethiopianYear, ethiopianMonth, 15),
    };
  }
  return {
    startDate: ethiopianToGregorian(ethiopianYear, ethiopianMonth, 16),
    endDate: ethiopianToGregorian(ethiopianYear, ethiopianMonth, lastDayOfMonth),
  };
}

/** Resolves which Ethiopian 15-day cycle a given Gregorian instant falls into. */
export function resolveCycleForDate(date: Date): {
  ethiopianYear: number;
  ethiopianMonth: number;
  cycleNumber: 1 | 2;
} {
  const eth = gregorianToEthiopian(date);
  const cycleNumber: 1 | 2 = eth.day <= 15 ? 1 : 2;
  return { ethiopianYear: eth.year, ethiopianMonth: eth.month, cycleNumber };
}
