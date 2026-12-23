"use client";

import React from "react";
import { useSession } from "next-auth/react";
import { useRequireRole } from "@/lib/auth";

// 先生のページ（/teacher/...）。学生は見られない（大事なルール）。
// サーバー側（src/middleware.js）で先に止めているが、念のため画面側でも、
// 先生だと確認できるまでは中身を一切表示しない。
export default function TeacherLayout({ children }) {
  useRequireRole("teacher"); // 先生でなければトップへ移動
  const { data: session, status } = useSession();

  if (status !== "authenticated" || session?.user?.role !== "teacher") {
    return (
      <div className="ui-page">
        <div className="ui-card ui-empty" role="status">確認中…</div>
      </div>
    );
  }
  return <>{children}</>;
}
