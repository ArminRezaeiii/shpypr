import * as cheerio from "cheerio";
import { Listing, ScrapeMeta, ScrapeResponse } from "./types";
import { parsePostedAt, isWithinRange, isBeforeRange } from "./parseDate";

// ------------------------------------------------------------------
// تنظیمات (برگرفته و تطبیق‌یافته از اسکریپت پایتون اصلی)
// ------------------------------------------------------------------
const BASE_URL = "https://www.sheypoor.com/s/sari/real-estate";
const ADVISOR_MARKER_TEXT = "مشاور این آگهی";

const MAX_PAGES = 12; // حداکثر تعداد صفحات لیست که واکشی می‌شود
const MAX_DETAIL_CHECKS = 25; // حداکثر تعداد آگهی که صفحه‌ی جزئیاتش برای فیلتر «مشاور» چک می‌شود
const LIST_DELAY_MS: [number, number] = [900, 1600];
const DETAIL_DELAY_MS: [number, number] = [700, 1300];
const REQUEST_TIMEOUT_MS = 15000;
// بودجه‌ی زمانی کل اجرا (برای جلوگیری از timeout در Vercel). اگر پلن Pro دارید
// و maxDuration را در route.ts افزایش دادید، می‌توانید این عدد را هم بزرگ‌تر کنید.
const TIME_BUDGET_MS = 50_000;

const HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept-Language": "fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomDelay([min, max]: [number, number]) {
  return sleep(min + Math.random() * (max - min));
}

async function fetchPage(url: string): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const resp = await fetch(url, { headers: HEADERS, signal: controller.signal });
      clearTimeout(timer);
      if (resp.ok) {
        return await resp.text();
      }
      if (resp.status === 403 || resp.status === 429) {
        await sleep(4000 + attempt * 3000);
        continue;
      }
    } catch {
      clearTimeout(timer);
      await sleep(1500 + attempt * 1500);
    }
  }
  return null;
}

// ------------------------------------------------------------------
// استخراج از __NEXT_DATA__ (روش اصلی، پایدارتر)
// ------------------------------------------------------------------
function extractNextData(html: string): unknown | null {
  const $ = cheerio.load(html);
  const script = $("script#__NEXT_DATA__").first();
  if (!script.length) return null;
  try {
    return JSON.parse(script.text());
  } catch {
    return null;
  }
}

function looksLikeListing(item: unknown): item is Record<string, unknown> {
  if (typeof item !== "object" || item === null) return false;
  const keys = Object.keys(item as Record<string, unknown>).map((k) => k.toLowerCase());
  const hasTitle = keys.includes("title") || keys.includes("name");
  const hasId = ["id", "slug", "token", "adid", "ad_id"].some((k) => keys.includes(k));
  return hasTitle && hasId;
}

function findListingsInJson(data: unknown): Record<string, unknown>[] {
  const found: Record<string, unknown>[][] = [];

  function walk(node: unknown) {
    if (Array.isArray(node)) {
      if (node.length > 1 && node.slice(0, 3).every(looksLikeListing)) {
        found.push(node as Record<string, unknown>[]);
      }
      node.forEach(walk);
    } else if (typeof node === "object" && node !== null) {
      Object.values(node as Record<string, unknown>).forEach(walk);
    }
  }

  walk(data);
  if (!found.length) return [];
  return found.reduce((a, b) => (b.length > a.length ? b : a));
}

function pick(item: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (item[k]) return item[k];
    const actual = Object.keys(item).find((ak) => ak.toLowerCase() === k.toLowerCase());
    if (actual && item[actual]) return item[actual];
  }
  return null;
}

function normalizeJsonListing(item: Record<string, unknown>): Listing | null {
  const title = pick(item, ["title", "name"]);
  if (!title) return null;

  const price = pick(item, ["price", "priceText", "price_text"]);
  const location = pick(item, ["cityTitle", "location", "district", "neighborhood", "cityName"]);
  const slugOrId = pick(item, ["slug", "token", "id", "adId", "ad_id"]);
  const image = pick(item, ["image", "thumbnail", "cover", "photo"]);
  const postedAt = pick(item, ["createdAt", "publishedAt", "date", "created_at"]);

  let url: string | null = null;
  if (typeof slugOrId === "string" && slugOrId.startsWith("http")) {
    url = slugOrId;
  } else if (slugOrId) {
    url = `https://www.sheypoor.com/v/${slugOrId}`;
  }

  const postedAtRaw = postedAt !== null && postedAt !== undefined ? String(postedAt) : null;
  const parsed = parsePostedAt(
    typeof postedAt === "number" ? postedAt : postedAtRaw
  );

  return {
    title: String(title).trim(),
    price: price ? String(price).trim() : null,
    location: location ? String(location).trim() : null,
    url,
    image: image ? String(image) : null,
    postedAtRaw,
    postedAtISO: parsed ? parsed.toISOString() : null,
  };
}

// ------------------------------------------------------------------
// روش پشتیبان: پارس مستقیم کارت‌های HTML
// ------------------------------------------------------------------
function parseListingCardsFallback(html: string): Listing[] {
  const $ = cheerio.load(html);
  const listings: Listing[] = [];
  const seen = new Set<string>();

  $('a[href*="/v/"]').each((_, el) => {
    const $a = $(el);
    const href = $a.attr("href") || "";
    if (!href || seen.has(href)) return;
    seen.add(href);

    const titleEl = $a.find("h2, h3, .title, [class*=title]").first();
    const title = (titleEl.length ? titleEl.text() : $a.text()).trim();
    if (!title) return;

    const priceEl = $a.find(".price, [class*=price]").first();
    const price = priceEl.length ? priceEl.text().trim() : null;

    const locEl = $a.find(".location, [class*=location], [class*=city]").first();
    const location = locEl.length ? locEl.text().trim() : null;

    const imgEl = $a.find("img").first();
    const image = imgEl.length ? imgEl.attr("src") || imgEl.attr("data-src") || null : null;

    const url = href.startsWith("http") ? href : `https://www.sheypoor.com${href}`;

    listings.push({
      title,
      price,
      location,
      url,
      image,
      postedAtRaw: null,
      postedAtISO: null,
    });
  });

  return listings;
}

function hasAdvisorMarker(detailHtml: string): boolean {
  if (!detailHtml) return false;
  const normalized = detailHtml.replace(/\u200c/g, " ");
  const marker = ADVISOR_MARKER_TEXT.replace(/\u200c/g, " ");
  return normalized.includes(marker);
}

// ------------------------------------------------------------------
// جریان اصلی: واکشی صفحات لیست + فیلتر بازه‌ی زمانی + چک صفحه‌ی جزئیات
// ------------------------------------------------------------------
export async function scrapeInDateRange(fromDate: Date, toDate: Date): Promise<ScrapeResponse> {
  const startTime = Date.now();
  const deadline = startTime + TIME_BUDGET_MS;
  const timeLeft = () => deadline - Date.now();

  const meta: ScrapeMeta = {
    pagesFetched: 0,
    totalRawSeen: 0,
    totalInDateRange: 0,
    dateUnknownSkipped: 0,
    advisorRemoved: 0,
    detailChecked: 0,
    detailUnchecked: 0,
    truncatedByTimeBudget: false,
    stoppedReason: "پایان طبیعی صفحه‌بندی",
  };

  const inRange: Listing[] = [];
  const seenKeys = new Set<string>();

  // مرحله ۱: صفحه‌بندی روی لیست آگهی‌ها + فیلتر بازه‌ی زمانی
  for (let page = 1; page <= MAX_PAGES; page++) {
    if (timeLeft() < 4000) {
      meta.truncatedByTimeBudget = true;
      meta.stoppedReason = "بودجه‌ی زمانی اجرا تمام شد (در مرحله‌ی لیست)";
      break;
    }

    const url = `${BASE_URL}?page=${page}`;
    const html = await fetchPage(url);
    meta.pagesFetched = page;

    if (!html) {
      meta.stoppedReason = `واکشی صفحه ${page} ناموفق بود`;
      break;
    }

    let pageListings: Listing[] = [];
    const nextData = extractNextData(html);
    if (nextData) {
      const rawItems = findListingsInJson(nextData);
      pageListings = rawItems
        .map(normalizeJsonListing)
        .filter((l): l is Listing => l !== null);
    }
    if (!pageListings.length) {
      pageListings = parseListingCardsFallback(html);
    }
    if (!pageListings.length) {
      meta.stoppedReason = `هیچ آگهی‌ای در صفحه ${page} پیدا نشد (پایان نتایج یا نیاز به اصلاح سلکتور)`;
      break;
    }

    let newCount = 0;
    let allOlderThanRange = pageListings.length > 0;

    for (const item of pageListings) {
      const key = item.url || item.title;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      newCount++;
      meta.totalRawSeen++;

      if (!item.postedAtISO) {
        meta.dateUnknownSkipped++;
        allOlderThanRange = false; // نامشخص است، نمی‌توانیم مطمئن باشیم که قدیمی‌تر است
        continue;
      }

      const date = new Date(item.postedAtISO);
      if (isWithinRange(date, fromDate, toDate)) {
        inRange.push(item);
        meta.totalInDateRange++;
        allOlderThanRange = false;
      } else if (isBeforeRange(date, fromDate)) {
        // این یکی قدیمی‌تر از بازه است؛ اگر همه‌ی صفحه همینطور بود، صفحه‌بندی را متوقف می‌کنیم
      } else {
        // جدیدتر از انتهای بازه (مثلاً بازه‌ای در گذشته انتخاب شده و این آگهی جدیدتر است)
        allOlderThanRange = false;
      }
    }

    if (newCount === 0) {
      meta.stoppedReason = "آگهی تکراری/جدیدی یافت نشد";
      break;
    }

    if (allOlderThanRange) {
      meta.stoppedReason = "به آگهی‌های قدیمی‌تر از ابتدای بازه رسیدیم (فرض: مرتب‌سازی بر اساس جدیدترین)";
      break;
    }

    await randomDelay(LIST_DELAY_MS);
  }

  // مرحله ۲: فقط برای آگهی‌های داخل بازه، صفحه‌ی جزئیات را برای فیلتر «مشاور» چک می‌کن
  const finalListings: Listing[] = [];
  const toCheck = inRange.slice(0, MAX_DETAIL_CHECKS);
  const rest = inRange.slice(MAX_DETAIL_CHECKS);

  for (const item of toCheck) {
    if (timeLeft() < 3000) {
      meta.truncatedByTimeBudget = true;
      meta.stoppedReason = "بودجه‌ی زمانی اجرا تمام شد (در مرحله‌ی بررسی جزئیات)";
      // بقیه‌ی موارد چک‌نشده را هم به‌عنوان «بررسی‌نشده» نگه دار
      finalListings.push(item);
      meta.detailUnchecked++;
      continue;
    }

    if (!item.url) {
      finalListings.push(item);
      meta.detailUnchecked++;
      continue;
    }

    const detailHtml = await fetchPage(item.url);
    meta.detailChecked++;

    if (detailHtml === null) {
      finalListings.push(item); // برای احتیاط نگه داشته می‌شود
    } else if (hasAdvisorMarker(detailHtml)) {
      meta.advisorRemoved++;
    } else {
      finalListings.push(item);
    }

    await randomDelay(DETAIL_DELAY_MS);
  }

  // مواردی که به سقف MAX_DETAIL_CHECKS نرسیدند: بدون چک نگه داشته می‌شوند
  for (const item of rest) {
    finalListings.push(item);
    meta.detailUnchecked++;
  }

  return { listings: finalListings, meta };
}
