import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "استخراج آگهی‌های املاک ساری | شیپور",
  description:
    "استخراج آگهی‌های املاک ساری از شیپور در یک بازه‌ی زمانی دلخواه، بدون آگهی‌های مشاوران.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fa" dir="rtl" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
