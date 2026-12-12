export interface EthiopianDate {
  year: number;
  /** 1..13 (Meskerem..Pagume) */
  month: number;
  /** 1..30 (1..5 or 1..6 for Pagume) */
  day: number;
}

export interface GregorianDate {
  year: number;
  /** 1..12 */
  month: number;
  /** 1..31 */
  day: number;
}

export interface EthiopianMonthInfo {
  number: number;
  english: string;
  amharic: string;
}

export const ETHIOPIAN_MONTHS: EthiopianMonthInfo[] = [
  { number: 1, english: 'Meskerem', amharic: 'መስከረም' },
  { number: 2, english: 'Tikimt', amharic: 'ጥቅምት' },
  { number: 3, english: 'Hidar', amharic: 'ኅዳር' },
  { number: 4, english: 'Tahsas', amharic: 'ታኅሣሥ' },
  { number: 5, english: 'Tir', amharic: 'ጥር' },
  { number: 6, english: 'Yekatit', amharic: 'የካቲት' },
  { number: 7, english: 'Megabit', amharic: 'መጋቢት' },
  { number: 8, english: 'Miazia', amharic: 'ሚያዝያ' },
  { number: 9, english: 'Ginbot', amharic: 'ግንቦት' },
  { number: 10, english: 'Sene', amharic: 'ሰኔ' },
  { number: 11, english: 'Hamle', amharic: 'ሐምሌ' },
  { number: 12, english: 'Nehase', amharic: 'ነሐሴ' },
  { number: 13, english: 'Pagume', amharic: 'ጳጉሜ' },
];

const ETHIOPIC_EPOCH = 1723856;

export function isEthiopianLeapYear(ethYear: number): boolean {
  return ((ethYear % 4) + 4) % 4 === 3;
}

export function getDaysInEthiopianMonth(ethYear: number, ethMonth: number): number {
  if (ethMonth === 13) {
    return isEthiopianLeapYear(ethYear) ? 6 : 5;
  }
  return 30;
}

export function gregorianToJdn(year: number, month: number, day: number): number {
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

export function jdnToGregorian(jdn: number): GregorianDate {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);

  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

export function ethiopianToJdn(year: number, month: number, day: number): number {
  return (
    ETHIOPIC_EPOCH +
    365 +
    365 * (year - 1) +
    Math.floor(year / 4) +
    30 * month +
    day -
    31
  );
}

export function jdnToEthiopian(jdn: number): EthiopianDate {
  const diff = jdn - ETHIOPIC_EPOCH;
  const r = ((diff % 1461) + 1461) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor(diff / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

export function gregorianToEthiopian(date: Date): EthiopianDate {
  const jdn = gregorianToJdn(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate()
  );
  return jdnToEthiopian(jdn);
}

export function ethiopianToGregorianDate(
  ethYear: number,
  ethMonth: number,
  ethDay: number,
  hours = 0,
  minutes = 0,
  seconds = 0
): Date {
  const maxDay = getDaysInEthiopianMonth(ethYear, ethMonth);
  const clampedDay = Math.max(1, Math.min(ethDay, maxDay));
  const jdn = ethiopianToJdn(ethYear, ethMonth, clampedDay);
  const g = jdnToGregorian(jdn);
  return new Date(g.year, g.month - 1, g.day, hours, minutes, seconds, 0);
}

export function getEthiopianMonthName(month: number, includeAmharic = false): string {
  const info = ETHIOPIAN_MONTHS[month - 1] ?? ETHIOPIAN_MONTHS[0];
  return includeAmharic ? `${info.english} (${info.amharic})` : info.english;
}

export function formatEthiopianDate(date: Date, includeAmharic = false): string {
  const eth = gregorianToEthiopian(date);
  const monthLabel = getEthiopianMonthName(eth.month, includeAmharic);
  return `${monthLabel} ${eth.day}, ${eth.year}`;
}
