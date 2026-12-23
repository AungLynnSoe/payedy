import { requirePermission, requireUser, requireStudentAccess, getAuthUser, canAccessStudent, unauthorized, forbidden } from "@/lib/apiAuth";
import { hasPermission } from "@/lib/permissions";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// GET /api/students/[studentId]/discounts
export async function GET(req, { params }) {
  const { studentId } = await params;
  const auth = await requireStudentAccess(studentId, "students.manage");
  if (auth.error) return auth.error;
  const discounts = await prisma.discount.findMany({
    where: { studentId },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(discounts);
}

// POST /api/students/[studentId]/discounts
export async function POST(req, { params }) {
  const { studentId } = await params;
  const auth = await requirePermission("students.manage");
  if (auth.error) return auth.error;
  try {
    const body = await req.json();
    const discount = await prisma.discount.create({
      data: {
        studentId,
        amount: Number(body.amount) || 0,
        reason: body.reason || "",
      },
    });
    return NextResponse.json(discount, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }
}
