"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import CoursePaymentFields, { GradeToggle } from "@/components/CoursePaymentFields";
import { computePlan, templateToForm, yen } from "@/lib/courseTemplate";
import "./edit.css";

export default function EditCoursePage() {
  const { id } = useParams();
  const router = useRouter();
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState({}); // { name: true, fee: true }
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const res = await fetch(`/api/courses?code=${encodeURIComponent(id)}`);
        if (!res.ok) throw new Error("not found");
        const list = await res.json();
        if (!list.length) { alert("Course not found"); router.push("/teacher/dashboard/course"); return; }
        const data = list[0];
        const tuition = data.tuition || data.fee || 0;
        // 保存されている月ごとの金額を、フォームの形（支払いのある月・月額・月ごとに変えた金額）に戻す
        const form = templateToForm(data.monthlyTemplate, data.pricePerMonth, tuition);
        setCourse({
          ...data,
          fee: tuition ? yen(tuition) : "",
          permonth: form.permonth,
          months: form.months,
          overrides: form.overrides,
        });
      } catch (err) {
        console.error("Error fetching course:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, [id, router]);

  const handleUpdate = async (e) => {
    e?.preventDefault?.();
    const plan = computePlan(course);
    const name = String(course.name || "").trim();
    const nextErrors = { name: !name, fee: !plan.feeN };
    setErrors(nextErrors);
    if (nextErrors.name || nextErrors.fee) {
      document.getElementById(nextErrors.name ? "edit-course-name" : "edit-course-fee")?.focus();
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/courses", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: course.code || id,
          name,
          year: course.year,
          tuition: plan.feeN,
          pricePerMonth: plan.monthlyN || null,
          // 支払いのある月の金額（キーは "01"〜"12"。外した月は保存しない。端数は最後の月）
          monthlyTemplate: Object.keys(plan.template).length > 0 ? plan.template : null,
          paymentAcademicYear: Number(course.paymentAcademicYear) || null,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      alert("コース情報を更新しました！");
      router.push("/teacher/dashboard/course");
    } catch (err) {
      alert("更新に失敗しました: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("本当にこのコースを削除しますか？")) return;
    try {
      const res = await fetch("/api/admin/courses", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: course.code || id }),
      });
      if (!res.ok) throw new Error(await res.text());
      alert("コースを削除しました。");
      router.push("/teacher/dashboard/course");
    } catch (err) {
      alert("削除に失敗しました: " + err.message);
    }
  };

  if (loading) return <p className="ui-empty">読み込み中…</p>;
  if (!course) return <p className="ui-empty">コースが見つかりません</p>;

  const code = course.code || id;

  return (
    <div className="ui-page edit-page-container">
      <div>
        <p className="ui-breadcrumb">
          <Link href="/teacher/dashboard/course">コース</Link>
          {" / "}
          <Link href={`/teacher/dashboard/course/${code}`}>{course.name || code}</Link>
          {" / "}編集
        </p>
        <h1 className="edit-title">コース編集</h1>
      </div>

      <form className="ui-card edit-card" onSubmit={handleUpdate} noValidate>
        <div className="ui-field">
          <label className="ui-label" htmlFor="edit-course-name">
            コース名<span className="ui-required" aria-hidden="true">*</span>
          </label>
          <input
            id="edit-course-name"
            className="ui-input"
            type="text"
            value={course.name || ""}
            aria-invalid={errors.name ? "true" : "false"}
            aria-describedby={errors.name ? "edit-course-name-error" : undefined}
            onChange={(e) => {
              setCourse({ ...course, name: e.target.value });
              if (errors.name) setErrors({ ...errors, name: false });
            }}
          />
          {errors.name && (
            <p id="edit-course-name-error" className="ui-field-error" role="alert">コース名を入力してください</p>
          )}
        </div>

        <GradeToggle value={course.year || "1st Year"} onChange={(year) => setCourse({ ...course, year })} />

        {/* 学費・月額・支払いのある月（コース追加と共通の部品） */}
        <CoursePaymentFields
          idPrefix="edit-course"
          fee={course.fee}
          permonth={course.permonth}
          months={course.months}
          overrides={course.overrides}
          feeError={!!errors.fee}
          onChange={(patch) => {
            setCourse((prev) => ({ ...prev, ...patch }));
            if (errors.fee && "fee" in patch) setErrors((prev) => ({ ...prev, fee: false }));
          }}
        />

        <div className="ui-field">
          <label className="ui-label" htmlFor="edit-course-pay-year">支払学年</label>
          <input
            id="edit-course-pay-year"
            className="ui-input"
            type="number"
            placeholder="2025"
            value={course.paymentAcademicYear ?? ""}
            onChange={(e) => setCourse({ ...course, paymentAcademicYear: Number(e.target.value) || null })}
          />
          <span className="ui-hint">支払いが始まる年度（例: 2025）</span>
        </div>

        <div className="edit-actions">
          <button type="button" className="ui-btn ui-btn-danger" onClick={handleDelete}>
            <Icon name="trash" size={18} />
            削除する
          </button>
          <button type="submit" className="ui-btn" disabled={saving}>
            {saving ? "更新中…" : "更新する"}
          </button>
        </div>
      </form>
    </div>
  );
}
