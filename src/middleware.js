// ページの入口での守り（サーバー側。画面が表示される前に判定する）
//
// 守るルール（大事。変えないこと）:
//   ・先生は学生のページ（/student/...）を見られる
//   ・学生は先生のページ（/teacher/...・/admin/...）を見られない
//   ・ログインしていない人は、どちらも見られない
// データは API 側でも 401/403 で守っている（src/lib/apiAuth.js）。ここはページの守り。
//
// 「先生」= token.role が "teacher" の人（権限マスタで学生以外のロールを付けた人もここに入る）。

import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

// /admin の画面ごとに必要な権限（権限マスタ）
const ADMIN_PERMISSIONS = [
  { prefix: "/admin/users", permission: "users.manage" },
  { prefix: "/admin/roles", permission: "users.manage" },
  { prefix: "/admin/logs", permission: "logs.view" },
];

const startsWith = (pathname, prefix) => pathname === prefix || pathname.startsWith(prefix + "/");

// ログインの情報（JWT）を読む。
// 本番（https）ではクッキーの名前が "__Secure-next-auth.session-token"、
// 手元（http）では "next-auth.session-token" になるので、両方を探す。
// （どちらも同じ秘密の鍵で暗号化されているので、偽物は読めない）
async function readToken(req) {
  const secret = process.env.NEXTAUTH_SECRET;
  return (
    (await getToken({ req, secret, secureCookie: true })) ||
    (await getToken({ req, secret, secureCookie: false }))
  );
}

export async function middleware(req) {
  const { pathname } = req.nextUrl;
  const token = await readToken(req);
  const go = (path) => NextResponse.redirect(new URL(path, req.url));

  // ログインしていない → ログイン画面へ
  if (!token) return go("/");

  const isTeacher = token.role === "teacher";

  // 先生・管理者のページ: 学生は入れない（自分のページへ戻す）
  if (startsWith(pathname, "/teacher") || startsWith(pathname, "/admin")) {
    if (!isTeacher) return go("/student/dashboard");

    const need = ADMIN_PERMISSIONS.find((r) => startsWith(pathname, r.prefix));
    if (need) {
      const perms = Array.isArray(token.permissions) ? token.permissions : null;
      // 権限の情報がまだ無い古いログインは、画面側と API 側の判定に任せる
      if (perms && !perms.includes(need.permission)) return go("/teacher/dashboard");
    }
  }

  // 学生のページ（/student/...）: 学生も先生も入れる。
  // ただし学生は、他の学生のページ（/student/dashboard/<ID>）は開けない → 自分のページへ
  if (!isTeacher) {
    const m = pathname.match(/^\/student\/dashboard\/([^/]+)/);
    const own = String(token.studentId || String(token.email || "").split("@")[0]).toLowerCase();
    if (m && own && decodeURIComponent(m[1]).toLowerCase() !== own) {
      return go(`/student/dashboard/${encodeURIComponent(own)}`);
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/teacher/:path*", "/admin/:path*", "/student/:path*"],
};
