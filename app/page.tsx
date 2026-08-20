"use client";

import { useMemo, useState } from "react";
import type { Listing, ScrapeMeta } from "@/lib/types";

function toInputDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatDate(iso: string | null): string {
  if (!iso) return "نامشخص";
  const d = new Date(iso);
  return d.toLocaleDateString("fa-IR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export default function Home() {
  const today = useMemo(() => new Date(), []);
  const weekAgo = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d;
  }, []);

  const [fromDate, setFromDate] = useState(toInputDate(weekAgo));
  const [toDate, setToDate] = useState(toInputDate(today));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [meta, setMeta] = useState<ScrapeMeta | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setListings(null);
    setMeta(null);

    try {
      const res = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromDate, toDate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "خطای نامشخص رخ داد.");
      } else {
        setListings(data.listings);
        setMeta(data.meta);
      }
    } catch {
      setError("ارتباط با سرور برقرار نشد.");
    } finally {
      setLoading(false);
    }
  }

  function downloadJSON() {
    if (!listings) return;
    const blob = new Blob([JSON.stringify(listings, null, 2)], {
      type: "application/json",
    });
    triggerDownload(blob, `sheypoor-sari-${fromDate}_${toDate}.json`);
  }

  function downloadCSV() {
    if (!listings) return;
    const header = ["عنوان", "قیمت", "موقعیت", "لینک", "تاریخ ثبت"];
    const rows = listings.map((l) => [
      l.title,
      l.price ?? "",
      l.location ?? "",
      l.url ?? "",
      formatDate(l.postedAtISO),
    ]);
    const csv =
      "\uFEFF" +
      [header, ...rows]
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    triggerDownload(blob, `sheypoor-sari-${fromDate}_${toDate}.csv`);
  }

  function triggerDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col min-h-screen">
      <header className="bg-pine text-paper">
        <div className="max-w-4xl mx-auto px-6 py-8">
          <p className="font-mono text-xs tracking-widest text-caspian-soft/70 mb-2">
            SHEYPOOR · SARI · REAL ESTATE
          </p>
          <h1 className="text-2xl md:text-3xl font-bold leading-relaxed">
            استخراج آگهی‌های املاک ساری
          </h1>
          <p className="mt-2 text-paper/80 leading-loose max-w-2xl">
            یک بازه‌ی زمانی انتخاب کنید تا فقط آگهی‌های ثبت‌شده در همان بازه از دسته‌ی
            املاک ساری در شیپور استخراج شوند؛ آگهی‌های ثبت‌شده توسط مشاوران املاک به‌صورت
            خودکار کنار گذاشته می‌شوند.
          </p>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-8">
        <form
          onSubmit={handleSubmit}
          className="bg-paper-raised border border-line rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-end gap-4"
        >
          <div className="flex-1">
            <label className="block text-sm text-ink-soft mb-1.5">از تاریخ</label>
            <input
              type="date"
              required
              value={fromDate}
              max={toDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full font-mono border border-line rounded-lg px-3 py-2.5 bg-paper focus:outline-none focus:ring-2 focus:ring-caspian"
            />
          </div>
          <div className="flex-1">
            <label className="block text-sm text-ink-soft mb-1.5">تا تاریخ</label>
            <input
              type="date"
              required
              value={toDate}
              min={fromDate}
              max={toInputDate(today)}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full font-mono border border-line rounded-lg px-3 py-2.5 bg-paper focus:outline-none focus:ring-2 focus:ring-caspian"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="bg-pine hover:bg-pine-deep disabled:opacity-60 text-paper font-medium rounded-lg px-6 py-2.5 transition-colors"
          >
            {loading ? "در حال استخراج..." : "استخراج آگهی‌ها"}
          </button>
        </form>

        {error && (
          <div className="mt-6 border border-clay/30 bg-clay/5 text-clay rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        {loading && (
          <div className="mt-8 text-ink-soft leading-loose text-sm">
            در حال واکشی صفحات آگهی و بررسی هر آگهی برای حذف موارد ثبت‌شده توسط
            مشاوران املاک... این کار به‌دلیل رعایت فاصله‌ی زمانی مؤدبانه بین
            درخواست‌ها ممکن است چند ده ثانیه طول بکشد.
          </div>
        )}

        {meta && (
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-soft font-mono">
            <span>صفحات بررسی‌شده: {meta.pagesFetched}</span>
            <span>در بازه‌ی زمانی: {meta.totalInDateRange}</span>
            <span>حذف‌شده (مشاور): {meta.advisorRemoved}</span>
            <span>بررسی جزئیات: {meta.detailChecked}</span>
            {meta.detailUnchecked > 0 && (
              <span className="text-clay">بررسی‌نشده: {meta.detailUnchecked}</span>
            )}
          </div>
        )}
        {meta?.truncatedByTimeBudget && (
          <p className="mt-2 text-xs text-clay leading-relaxed">
            زمان اجرا به سقف مجاز رسید و نتایج ممکن است ناقص باشند؛ بازه‌ی زمانی کوچک‌تری
            انتخاب کنید یا دوباره تلاش کنید. ({meta.stoppedReason})
          </p>
        )}

        {listings && (
          <div className="mt-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-lg">
                {listings.length} آگهی یافت شد
              </h2>
              {listings.length > 0 && (
                <div className="flex gap-2">
                  <button
                    onClick={downloadCSV}
                    className="text-sm border border-line rounded-lg px-3 py-1.5 hover:border-caspian hover:text-caspian transition-colors"
                  >
                    دانلود CSV
                  </button>
                  <button
                    onClick={downloadJSON}
                    className="text-sm border border-line rounded-lg px-3 py-1.5 hover:border-caspian hover:text-caspian transition-colors"
                  >
                    دانلود JSON
                  </button>
                </div>
              )}
            </div>

            {listings.length === 0 ? (
              <div className="border border-dashed border-line rounded-xl px-6 py-10 text-center text-ink-soft">
                هیچ آگهی‌ای در این بازه‌ی زمانی پیدا نشد. بازه‌ی دیگری را امتحان کنید.
              </div>
            ) : (
              <ul className="flex flex-col gap-3">
                {listings.map((l, i) => (
                  <li
                    key={l.url ?? `${l.title}-${i}`}
                    className="border border-line bg-paper-raised rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                  >
                    <div className="flex-1 min-w-0">
                      <a
                        href={l.url ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium hover:text-caspian transition-colors"
                      >
                        {l.title}
                      </a>
                      <p className="text-sm text-ink-soft mt-0.5">
                        {l.location ?? "موقعیت نامشخص"}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0 font-mono text-sm">
                      <span className="text-clay">{l.price ?? "توافقی"}</span>
                      <span className="text-ink-soft">
                        {formatDate(l.postedAtISO)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-line">
        <div className="max-w-4xl mx-auto px-6 py-4 text-xs text-ink-soft leading-relaxed">
          داده‌ها مستقیماً و زنده از شیپور واکشی می‌شوند. استفاده از این ابزار طبق
          قوانین و ToS شیپور مسئولیت شماست.
        </div>
      </footer>
    </div>
  );
}
