// メールアドレスごとのロールの割り当て（権限マスタ）
// GET    /api/admin/staff  → { assignments: [{ email, roleKey, roleName, updatedBy, updatedAt }], envAdmins: [...] }
// PUT    /api/admin/staff  → 割り当てる { email, roleKey }
// DELETE /api/admin/staff  → 割り当てを外す { email }（メールアドレスの形から学生・教員に戻る）
// どれも「ユーザー管理」の権限が必要。管理者が1人もいなくなる変更はできない。

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/apiAuth";
import { ADMIN_ROLE, countAdmins } from "@/lib/roles";
import { logAudit } from "@/lib/audit";

const bad = (message, status = 400) => NextResponse.json({ error: message }, { status });
const normEmail = (e) => String(e || "").trim().toLowerCase();
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

const envAdmins = () =>
  String(process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

async function listAssignments() {
  const rows = await prisma.staffRole.findMany({
    include: { role: { select: { name: true } } },
    orderBy: { email: "asc" },
  });
  return rows.map((r) => ({
    email: r.email,
    roleKey: r.roleKey,
    roleName: r.role?.name || r.roleKey,
    updatedBy: r.updatedBy,
    updatedAt: r.updatedAt,
  }));
}

export async function GET() {
  const auth = await requirePermission("users.manage");
  if (auth.error) return auth.error;
  return NextResponse.json({ assignments: await listAssignments(), envAdmins: envAdmins() });
}

export async function PUT(req) {
  const auth = await requirePermission("users.manage");
  if (auth.error) return auth.error;
  const body = await req.json().catch(() => ({}));
  const email = normEmail(body.email);
  const roleKey = String(body.roleKey || "");
  if (!isEmail(email)) return bad("メールアドレスを正しく入力してください");
  const role = await prisma.role.findUnique({ where: { key: roleKey } });
  if (!role) return bad("ロールが見つかりません", 404);

  // 管理者から別のロールに変えるときは、管理者が残るか確かめる
  if (roleKey !== ADMIN_ROLE) {
    const current = await prisma.staffRole.findUnique({ where: { email } });
    if (current?.roleKey === ADMIN_ROLE && (await countAdmins({ excludeEmail: email })) === 0) {
      return bad("管理者が1人もいなくなるため変更できません", 409);
    }
  }

  const updatedBy = auth.user.email || auth.user.studentId || null;
  await prisma.staffRole.upsert({
    where: { email },
    update: { roleKey, updatedBy },
    create: { email, roleKey, updatedBy },
  });
  await logAudit({
    actor: updatedBy,
    actorName: auth.user.name,
    action: "STAFF_ROLE_UPDATE",
    targetType: "User",
    targetId: `${email} → ${roleKey}`,
  });
  return NextResponse.json({ assignments: await listAssignments(), envAdmins: envAdmins() });
}

export async function DELETE(req) {
  const auth = await requirePermission("users.manage");
  if (auth.error) return auth.error;
  const body = await req.json().catch(() => ({}));
  const email = normEmail(body.email);
  const current = await prisma.staffRole.findUnique({ where: { email } });
  if (!current) return NextResponse.json({ assignments: await listAssignments(), envAdmins: envAdmins() });

  if (current.roleKey === ADMIN_ROLE && (await countAdmins({ excludeEmail: email })) === 0) {
    return bad("管理者が1人もいなくなるため外せません", 409);
  }

  await prisma.staffRole.delete({ where: { email } });
  await logAudit({
    actor: auth.user.email || auth.user.studentId,
    actorName: auth.user.name,
    action: "STAFF_ROLE_REMOVE",
    targetType: "User",
    targetId: email,
  });
  return NextResponse.json({ assignments: await listAssignments(), envAdmins: envAdmins() });
}
