"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { hasPermission } from "@/lib/permissions";

// /admin の各画面に必要な権限（権限マスタ）
// 本当の守りはサーバー側（API が 401/403 を返す）。ここは画面の出し分けだけ。
const REQUIRED = [
  { prefix: "/admin/users", permission: "users.manage" },
  { prefix: "/admin/roles", permission: "users.manage" },
  { prefix: "/admin/logs", permission: "logs.view" },
];

export default function AdminLayout({ children }) {
  const pathname = usePathname() || "";
  const { data: session, status } = useSession();
  const need = REQUIRED.find((r) => pathname.startsWith(r.prefix));

  if (status !== "authenticated") {
    return (
      <div className="ui-page">
        <div className="ui-card ui-empty" role="status">読み込み中…</div>
      </div>
    );
  }

  // 学生は /admin を一切見られない（大事なルール）。先生でも、必要な権限が無ければ見られない
  const isTeacher = session?.user?.role === "teacher";
  if (!isTeacher || (need && !hasPermission(session?.user, need.permission))) {
    return (
      <div className="ui-page">
        <div className="ui-card ui-empty" role="alert">
          <p style={{ margin: "0 0 12px", fontWeight: 600, color: "var(--text)" }}>
            この画面を見る権限がありません
          </p>
          <p style={{ margin: "0 0 16px" }}>必要なときは管理者に「権限マスタ」で権限を付けてもらってください。</p>
          <Link href="/" className="ui-btn ui-btn-secondary">トップへ戻る</Link>
        </div>
      </div>
    );
  }

  return children;
}
