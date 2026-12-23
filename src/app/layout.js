import React from "react";
import { Inter, Zen_Kaku_Gothic_New, Noto_Sans_JP } from "next/font/google";
import Providers from "@/app/providers/Providers";
import Footer from "@/components/Footer";
import { THEME_BOOT_SCRIPT } from "@/lib/themeBoot";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

// 日本語フォントはサイズが大きいので preload しない（unicode-range で必要な分だけ読み込まれる）
const zenKaku = Zen_Kaku_Gothic_New({
  weight: ["500", "700"],
  variable: "--font-zen-kaku",
  display: "swap",
  preload: false,
});

const notoJp = Noto_Sans_JP({
  variable: "--font-noto-jp",
  display: "swap",
  preload: false,
});

// Root application layout. Added <head> with responsive meta tag to ensure
// proper mobile viewport scaling on smartphones.
export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${zenKaku.variable} ${notoJp.variable}`}
      // テーマカラーのスクリプトが <html> の style を書き換えるので、その差分の警告を出さない
      suppressHydrationWarning
    >
      <head>
        {/* 保存済みのテーマカラーを、画面が描かれる前に当てる */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <meta
          name="viewport"
          content="width=device-width,initial-scale=1,maximum-scale=1"
        />
        <meta charSet="utf-8" />
      </head>
      <body className="appRoot">
        <Providers>{children}</Providers>
        <Footer />
      </body>
    </html>
  );
}
