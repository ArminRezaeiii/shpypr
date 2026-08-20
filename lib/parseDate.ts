/**
 * تبدیل مقدار تاریخ ثبت آگهی (که ممکن است تاریخ دقیق ISO، تایم‌استمپ یونیکس،
 * یا عبارت نسبی فارسی مثل «۲ روز پیش» باشد) به یک شیء Date.
 *
 * ⚠️ این تابع حدسی/heuristic است چون قالب دقیقی که شیپور برای تاریخ آگهی
 * برمی‌گرداند مشخص نیست (و ممکن است در طول زمان تغییر کند). اگر بعد از اجرا
 * دیدید فیلتر زمانی درست کار نمی‌کند، مقدار خام (postedAtRaw) که در خروجی
 * برمی‌گردد را بررسی کنید و الگوهای زیر را با آن تطبیق دهید.
 */

const PERSIAN_DIGITS: Record<string, string> = {
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

function normalizeDigits(input: string): string {
  return input.replace(/[۰-۹]/g, (d) => PERSIAN_DIGITS[d] ?? d);
}

function extractNumber(text: string): number {
  const normalized = normalizeDigits(text);
  const match = normalized.match(/\d+/);
  return match ? parseInt(match[0], 10) : 1;
}

/**
 * @param raw مقدار خام تاریخ از دیتای صفحه
 * @param now زمان مرجع (به‌طور پیش‌فرض همین لحظه)
 */
export function parsePostedAt(
  raw: string | number | null | undefined,
  now: Date = new Date()
): Date | null {
  if (raw === null || raw === undefined) return null;

  // تایم‌استمپ عددی (ثانیه یا میلی‌ثانیه)
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    const ms = raw > 1e12 ? raw : raw * 1000;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? null : d;
  }

  const text = raw.trim();
  if (!text) return null;

  // اگر رشته‌ی عددی خالص باشد (تایم‌استمپ به‌صورت رشته)
  const normalizedText = normalizeDigits(text);
  if (/^\d+$/.test(normalizedText)) {
    return parsePostedAt(parseInt(normalizedText, 10), now);
  }

  // تلاش برای پارس مستقیم به‌عنوان تاریخ ISO / استاندارد
  const direct = new Date(normalizedText);
  if (!isNaN(direct.getTime()) && /\d{4}-\d{2}-\d{2}/.test(normalizedText)) {
    return direct;
  }

  const t = normalizedText;

  if (/امروز/.test(t)) return new Date(now);
  if (/دیروز/.test(t)) return addDays(now, -1);
  if (/پریروز/.test(t)) return addDays(now, -2);
  if (/(لحظات?ی?\s*پیش|هم[‌ ]?اکنون|چند\s*لحظه)/.test(t)) return new Date(now);

  if (/دقیقه/.test(t)) return addMinutes(now, -extractNumber(t));
  if (/ساعت/.test(t)) return addHours(now, -extractNumber(t));
  if (/هفته/.test(t)) return addDays(now, -7 * extractNumber(t));
  if (/ماه/.test(t)) return addDays(now, -30 * extractNumber(t));
  if (/سال/.test(t)) return addDays(now, -365 * extractNumber(t));
  if (/روز/.test(t)) return addDays(now, -extractNumber(t));

  // نتوانستیم تشخیص دهیم
  return null;
}

function addMinutes(d: Date, m: number): Date {
  return new Date(d.getTime() + m * 60 * 1000);
}
function addHours(d: Date, h: number): Date {
  return new Date(d.getTime() + h * 60 * 60 * 1000);
}
function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 24 * 60 * 60 * 1000);
}

/** بررسی اینکه آیا تاریخ در بازه‌ی [from, to] (هر دو شامل، تا پایان روز to) قرار دارد */
export function isWithinRange(date: Date, from: Date, to: Date): boolean {
  const endOfTo = new Date(to);
  endOfTo.setHours(23, 59, 59, 999);
  const startOfFrom = new Date(from);
  startOfFrom.setHours(0, 0, 0, 0);
  return date.getTime() >= startOfFrom.getTime() && date.getTime() <= endOfTo.getTime();
}

/** آیا این تاریخ قطعاً قدیمی‌تر از ابتدای بازه است (برای تصمیم توقف صفحه‌بندی) */
export function isBeforeRange(date: Date, from: Date): boolean {
  const startOfFrom = new Date(from);
  startOfFrom.setHours(0, 0, 0, 0);
  return date.getTime() < startOfFrom.getTime();
}
