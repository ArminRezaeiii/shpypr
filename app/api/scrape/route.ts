import { NextRequest, NextResponse } from "next/server";
import { scrapeInDateRange } from "@/lib/scraper";
import { ScrapeRequestBody } from "@/lib/types";

export const runtime = "nodejs";
// حداکثر زمان اجرای تابع سرور. در پلن رایگان (Hobby) ورسل معمولاً تا ۶۰ ثانیه
// مجاز است. اگر پلن Pro دارید و بازه‌های زمانی بزرگ‌تر/دقیق‌تر می‌خواهید،
// این عدد را (و TIME_BUDGET_MS در lib/scraper.ts را) افزایش دهید.
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let body: ScrapeRequestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "بدنه‌ی درخواست نامعتبر است" }, { status: 400 });
  }

  const { fromDate, toDate } = body;
  if (!fromDate || !toDate) {
    return NextResponse.json(
      { error: "تاریخ شروع و پایان هر دو الزامی هستند" },
      { status: 400 }
    );
  }

  const from = new Date(fromDate);
  const to = new Date(toDate);

  if (isNaN(from.getTime()) || isNaN(to.getTime())) {
    return NextResponse.json({ error: "قالب تاریخ نامعتبر است" }, { status: 400 });
  }

  if (from.getTime() > to.getTime()) {
    return NextResponse.json(
      { error: "تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد" },
      { status: 400 }
    );
  }

  try {
    const result = await scrapeInDateRange(from, to);
    return NextResponse.json(result);
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: "خطا در حین استخراج آگهی‌ها. دوباره تلاش کنید." },
      { status: 500 }
    );
  }
}
