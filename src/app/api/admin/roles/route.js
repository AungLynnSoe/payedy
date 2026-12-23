// 権限マスタ（ロールと、ロールごとの権限）
// GET    /api/admin/roles            → { roles, permissions }（ロールの一覧と、選べる権限の一覧）
// POST   /api/admin/roles            → ロールを追加 { key, name, description?, permissions }
// PUT    /api/admin/roles            → ロールを変更 { key, name?, description?, permissions? }
// DELETE /api/admin/roles            → ロールを削除 { key }（最初からあるロール・使用中のロールは消せない）
// どれも「ユーザー管理」の権限が必要。

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/apiAuth";
import { PERMISSIONS, ALL_PERMISSION_KEYS } from "@/lib/permissions";
import { ADMIN_ROLE, STUDENT_ROLE } from "@/lib/roles";
import { logAudit } from "@/lib/audit";

const bad = (message, status = 400) => NextResponse.json({ error: message }, { status });
const cleanPermissions = (list) =>
  Array.isArray(list) ? [...new Set(list.filter((k) => ALL_PERMISSION_KEYS.includes(k)))] : [];

async function listRoles() {
  const roles = await prisma.role.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { staff: true } } },
  });
  return roles.map(({ _count, ...r }) => ({
    ...r,
    permissions:
      r.key === ADMIN_ROLE ? ALL_PERMISSION_KEYS : r.key === STUDENT_ROLE ? [] : cleanPermissions(r.permissions),
    assignedCount: _count.staff,
    // 管理者は常にすべての権限・学生は常に権限なし（どちらも変えられない）
    locked: r.key === ADMIN_ROLE || r.key === STUDENT_ROLE,
  }));
}

export async function GET() {
  const auth = await requirePermission("users.manage");
  if (auth.error) return auth.error;
  return NextResponse.json({ roles: await listRoles(), permissions: PERMISSIONS });
}

export async function POST(req) {
  const auth = await requirePermission("users.manage");
  if (auth.error) return auth.error;
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const key = String(body.key || "").trim().toLowerCase();
  if (!name) return bad("ロール名を入力してください");
  if (!/^[a-z][a-z0-9_-]{1,31}$/.test(key)) {
    return bad("ロールの ID は半角英小文字で始まる2〜32文字（英数字・-・_）にしてください");
  }
  if (await prisma.role.findUnique({ where: { key } })) return bad("同じ ID のロールがあります", 409);

  await prisma.role.create({
    data: {
      key,
      name,
      description: String(body.description || ""),
      permissions: cleanPermissions(body.permissions),
      isSystem: false,
      sortOrder: 100,
    },
  });
  await logAudit({
    actor: auth.user.email || auth.user.studentId,
    actorName: auth.user.name,
    action: "ROLE_CREATE",
    targetType: "Role",
    targetId: key,
  });
  return NextResponse.json({ roles: await listRoles() }, { status: 201 });
}

export async function PUT(req) {
  const auth = await requirePermission("users.manage");
  if (auth.error) return auth.error;
  const body = await req.json().catch(() => ({}));
  const key = String(body.key || "");
  const role = await prisma.role.findUnique({ where: { key } });
  if (!role) return bad("ロールが見つかりません", 404);

  const data = {};
  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return bad("ロール名を入力してください");
    data.name = name;
  }
  if (body.description !== undefined) data.description = String(body.description);
  if (body.permissions !== undefined) {
    if (key === ADMIN_ROLE) return bad("管理者の権限は変えられません（常にすべての権限です）");
    if (key === STUDENT_ROLE) return bad("学生の権限は変えられません（学生は自分のデータだけ見られます）");
    data.permissions = cleanPermissions(body.permissions);
  }

  await prisma.role.update({ where: { key }, data });
  await logAudit({
    actor: auth.user.email || auth.user.studentId,
    actorName: auth.user.name,
    action: "ROLE_UPDATE",
    targetType: "Role",
    targetId: key,
  });
  return NextResponse.json({ roles: await listRoles() });
}

export async function DELETE(req) {
  const auth = await requirePermission("users.manage");
  if (auth.error) return auth.error;
  const body = await req.json().catch(() => ({}));
  const key = String(body.key || "");
  const role = await prisma.role.findUnique({
    where: { key },
    include: { _count: { select: { staff: true } } },
  });
  if (!role) return bad("ロールが見つかりません", 404);
  if (role.isSystem) return bad("最初からあるロールは削除できません");
  if (role._count.staff > 0) {
    return bad(`このロールは ${role._count.staff} 人に割り当てられています。先に別のロールに変えてください`, 409);
  }

  await prisma.role.delete({ where: { key } });
  await logAudit({
    actor: auth.user.email || auth.user.studentId,
    actorName: auth.user.name,
    action: "ROLE_DELETE",
    targetType: "Role",
    targetId: key,
  });
  return NextResponse.json({ roles: await listRoles() });
}
