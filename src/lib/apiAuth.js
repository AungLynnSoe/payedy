// API ルートの権限チェック（サーバー専用）
//
// 使い方:
//   const auth = await requirePermission("payments.approve");
//   if (auth.error) return auth.error;
//   // auth.user で操作者がわかる
//
// 学生が自分のデータだけを触れる API では:
//   const auth = await requireStudentAccess(studentId, "students.manage");
//   （本人か、"students.manage" 権限を持つ人だけが通る）

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { defaultPermissionsFor, hasPermission } from "@/lib/permissions";

const unauthorized = () => NextResponse.json({ error: "unauthenticated" }, { status: 401 });
const forbidden = () => NextResponse.json({ error: "forbidden" }, { status: 403 });

// ログイン中のユーザー（いなければ null）
export async function getAuthUser() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return null;
  const u = session.user;
  const studentId = String(u.studentId || String(u.email || "").split("@")[0] || "").toLowerCase();
  // 学生（role が teacher でない人）は、どんな設定でも権限なし（大事なルール）
  const permissions = u.role !== "teacher"
    ? []
    : Array.isArray(u.permissions)
      ? u.permissions
      : defaultPermissionsFor({ role: u.role, isAdmin: u.isAdmin });
  return { ...u, studentId, permissions };
}

// ログインしていれば通す
export async function requireUser() {
  const user = await getAuthUser();
  if (!user) return { error: unauthorized() };
  return { user };
}

// 指定の権限を持っていれば通す
export async function requirePermission(key) {
  const user = await getAuthUser();
  if (!user) return { error: unauthorized() };
  if (!hasPermission(user, key)) return { error: forbidden() };
  return { user };
}

// 本人か、指定の権限を持つ人なら通す
export function canAccessStudent(user, studentId, key = "students.manage") {
  if (!user) return false;
  if (hasPermission(user, key)) return true;
  return !!studentId && user.studentId === String(studentId).toLowerCase();
}

export async function requireStudentAccess(studentId, key = "students.manage") {
  const user = await getAuthUser();
  if (!user) return { error: unauthorized() };
  if (!canAccessStudent(user, studentId, key)) return { error: forbidden() };
  return { user };
}

export { unauthorized, forbidden };
