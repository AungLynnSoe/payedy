import { requirePermission, requireUser, requireStudentAccess, getAuthUser, canAccessStudent, unauthorized, forbidden } from "@/lib/apiAuth";
import { hasPermission } from "@/lib/permissions";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// GET /api/students/[studentId]
export async function GET(req, { params }) {
  const { studentId } = await params;
  const auth = await requireStudentAccess(studentId, "students.manage");
  if (auth.error) return auth.error;
  const student = await prisma.student.findUnique({ where: { studentId } });
  if (!student) return NextResponse.json(null, { status: 404 });
  return NextResponse.json(student);
}

// DELETE /api/students/[studentId]
export async function DELETE(req, { params }) {
  const { studentId } = await params;
  const auth = await requirePermission("students.manage");
  if (auth.error) return auth.error;
  try {
    await prisma.paymentSchedule.deleteMany({ where: { studentId } });
    await prisma.discount.deleteMany({ where: { studentId } });
    await prisma.student.delete({ where: { studentId } });
    return NextResponse.json({ deleted: true });
  } catch (e) {
    if (e?.code === "P2025") return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}

// PATCH /api/students/[studentId]
export async function PATCH(req, { params }) {
  const { studentId } = await params;
  const auth = await requireStudentAccess(studentId, "students.manage");
  if (auth.error) return auth.error;
  // 本人が変えられるのは自分の基本情報だけ（ロール・学費・支払い済み額は先生だけ）
  const isStaff = hasPermission(auth.user, "students.manage");
  try {
    const body = await req.json();
    const allowed = ["name", "nameKana", "courseId", "courseKey", "courseDocId", "startMonth",
      "entranceYear", "grade", "gradeJP", "gradeEN", "totalFees", "paidAmount", "role"];
    const data = {};
    const staffOnly = ["role", "totalFees", "paidAmount"];
    for (const key of allowed) {
      if (!isStaff && staffOnly.includes(key)) continue;
      if (body[key] !== undefined) data[key] = body[key];
    }
    const updated = await prisma.student.update({ where: { studentId }, data });
    return NextResponse.json(updated);
  } catch (e) {
    if (e?.code === "P2025") return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
