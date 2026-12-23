"use client";

import React from "react";
import { usePathname } from "next/navigation";
import Header from "./Header";
import Sidebar from "./Sidebar";
import styles from "./Sidebar.module.css";

// URL ごとに外枠を切り替える（ハンドオフ §3）
// - 先生・管理者の画面: 左サイドバー
// - 学生ダッシュボード（/student/dashboard）: ページ自身が上のバーと下タブを描くので外枠なし
// - ログイン画面（/）: ページ自身が上のバーを描くので外枠なし
// - それ以外（ログイン・エラーなど）: 今までのヘッダー
function layoutFor(pathname = "") {
  if (
    pathname.startsWith("/teacher") ||
    pathname.startsWith("/admin") ||
    /^\/student\/dashboard\/[^/]+/.test(pathname) // 学生の詳細（先生用）
  ) {
    return "sidebar";
  }
  // ログイン画面（/）は自分の上のバーを持っているので、共通ヘッダーは出さない
  if (pathname === "/" || pathname === "/student/dashboard") return "bare";
  return "header";
}

export default function AppShell({ children }) {
  const pathname = usePathname();
  const layout = layoutFor(pathname || "");

  if (layout === "sidebar") {
    return (
      <div className={styles.shell}>
        <Sidebar />
        <main className={styles.main}>{children}</main>
      </div>
    );
  }

  if (layout === "bare") return <>{children}</>;

  return (
    <>
      <Header />
      {children}
    </>
  );
}
