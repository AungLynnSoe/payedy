// ログイン中の人のロールと権限を決める（サーバー専用）
//
// 決め方（上から順に）:
//   1. .env の ADMIN_EMAILS にあるメール → 管理者（権限マスタの設定に関係なく、常にすべての権限）
//   2. 権限マスタでロールを割り当てたメール（StaffRole）→ そのロール
//   3. それ以外 → 今まで通り、メールアドレスの形から「学生」か「教員」
// 権限は Role テーブル（権限マスタ）から読む。データベースが使えないときは、今まで通りの決め方に戻す。

import { prisma } from "@/lib/prisma";
import { isAdminEmail } from "@/data/users";
import { ALL_PERMISSION_KEYS, defaultPermissionsFor } from "@/lib/permissions";

export const ADMIN_ROLE = "admin";
// 学生ロールは権限なしで固定（学生は自分のデータだけ。大事なルール）
export const STUDENT_ROLE = "student";
const FALLBACK_NAMES = { student: "学生", teacher: "教員", admin: "管理者" };

const validPermissions = (list) =>
  Array.isArray(list) ? list.filter((k) => ALL_PERMISSION_KEYS.includes(k)) : [];

/**
 * @param {string} email
 * @param {string} emailRole  メールの形から決めたロール（"student" | "teacher"）
 * @returns {{ roleKey, roleName, permissions, isAdmin, role }}
 *   role: 画面の古い判定用。学生以外のロールは "teacher"（先生側の画面に入れる）
 */
export async function resolveAccess(email, emailRole = "student") {
  const lower = String(email || "").trim().toLowerCase();
  const envAdmin = isAdminEmail(lower);

  let roleKey = envAdmin ? ADMIN_ROLE : emailRole === "teacher" ? "teacher" : "student";
  let roleName = FALLBACK_NAMES[roleKey];
  let permissions = defaultPermissionsFor({ role: emailRole, isAdmin: envAdmin });

  try {
    if (!envAdmin && lower) {
      const assigned = await prisma.staffRole.findUnique({ where: { email: lower } });
      if (assigned) roleKey = assigned.roleKey;
    }
    const role = await prisma.role.findUnique({ where: { key: roleKey } });
    if (role) {
      roleName = role.name;
      permissions = validPermissions(role.permissions);
    }
  } catch (e) {
    // マイグレーション前など、テーブルが無いときは今まで通りの決め方のまま
    console.warn("[roles] 権限マスタを読めませんでした。メールの形から決めます:", e?.message || e);
  }

  // 管理者は常にすべての権限（設定の間違いで誰も管理できなくなるのを防ぐ）
  if (roleKey === ADMIN_ROLE) permissions = ALL_PERMISSION_KEYS.slice();
  // 学生は、権限マスタの設定に関係なく権限なし（自分のデータだけ）
  if (roleKey === STUDENT_ROLE) permissions = [];

  return {
    roleKey,
    roleName,
    permissions,
    isAdmin: roleKey === ADMIN_ROLE,
    role: roleKey === "student" ? "student" : "teacher",
  };
}

// 管理者が1人もいなくならないかの確認（権限マスタで割り当てた管理者 + ADMIN_EMAILS の人数）
export async function countAdmins({ excludeEmail } = {}) {
  const envAdmins = String(process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const assigned = await prisma.staffRole.findMany({ where: { roleKey: ADMIN_ROLE } });
  const ex = String(excludeEmail || "").toLowerCase();
  // ADMIN_EMAILS の人は割り当てを変えても管理者のままなので、除外しない
  const all = new Set([...envAdmins, ...assigned.map((a) => a.email).filter((e) => e !== ex)]);
  return all.size;
}
