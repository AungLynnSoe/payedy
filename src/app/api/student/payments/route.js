import { requirePermission, requireUser, requireStudentAccess, getAuthUser, canAccessStudent, unauthorized, forbidden } from "@/lib/apiAuth";
import { hasPermission } from "@/lib/permissions";
import { getPaidForStudent, setPaidForStudent } from "@/data/payments";

export async function GET(req) {
  const auth = await requirePermission("students.manage");
  if (auth.error) return auth.error;
  try {
    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId");
    if (!studentId) return new Response("Missing studentId", { status: 400 });
    const paid = getPaidForStudent(studentId);
    return new Response(JSON.stringify({ studentId, paid }), { status: 200 });
  } catch (e) {
    return new Response("Bad request", { status: 400 });
  }
}

export async function POST(req) {
  const auth = await requirePermission("students.manage");
  if (auth.error) return auth.error;
  try {
    const body = await req.json();
    const { studentId, paid } = body;
    if (!studentId) return new Response("Missing studentId", { status: 400 });
    const n = setPaidForStudent(studentId, paid || 0);
    return new Response(JSON.stringify({ studentId, paid: n }), {
      status: 201,
    });
  } catch (e) {
    return new Response("Bad request", { status: 400 });
  }
}
