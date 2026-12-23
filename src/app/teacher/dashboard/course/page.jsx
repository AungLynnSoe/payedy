"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import CoursePaymentFields, { GradeToggle } from "@/components/CoursePaymentFields";
import { SCHOOL_MONTHS, computePlan } from "@/lib/courseTemplate";
import "./page.css";

const BLANK_COURSE = {
  name: "", nameJa: "", nameEn: "", fee: "", permonth: "",
  months: SCHOOL_MONTHS.slice(), // 支払いのある月（最初は全部）
  overrides: {}, // 月ごとに変えた金額
  year: "1st Year", paymentAcademicYear: new Date().getFullYear(),
};

export default function CoursesPage() {
  const [courses, setCourses] = useState([]);
  const [newCourse, setNewCourse] = useState(BLANK_COURSE);
  const [activeYear, setActiveYear] = useState("All");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [errors, setErrors] = useState({}); // { name: true, fee: true }
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  // 追加したあとのお知らせを3秒で消す
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const openModal = () => {
    setNewCourse(BLANK_COURSE);
    setErrors({});
    setIsModalOpen(true);
  };
  const closeModal = () => {
    setErrors({});
    setIsModalOpen(false);
  };

  // モーダルを開いている間は Esc で閉じる
  useEffect(() => {
    if (!isModalOpen) return;
    const onKey = (e) => { if (e.key === "Escape") closeModal(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isModalOpen]);

  // 支払いのある月と各月の金額（lib/courseTemplate.js）
  const plan = computePlan(newCourse);

  const fetchCourses = async () => {
    try {
      const res = await fetch("/api/courses");
      if (res.ok) setCourses(await res.json());
    } catch (e) { /* ignore */ }
  };

  useEffect(() => {
    fetchCourses();
    const interval = setInterval(fetchCourses, 10000);
    return () => clearInterval(interval);
  }, []);

  const determineCourseKey = (courseName = "") => {
    const name = courseName.toLowerCase().trim().replace(/\s+/g, "").replace("コース", "").replace("科", "");
    const nameMap = {
      japanese: ["日本語ビジネス", "日本語", "japanese"],
      kokusai: ["国際ビジネス", "国際", "kokusai"],
      it: ["it", "情報技術"],
      web: ["web", "ウェブ"],
      global: ["global", "グローバル"],
    };
    for (const [key, values] of Object.entries(nameMap)) {
      if (values.some((v) => name.includes(v))) return key;
    }
    return name.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  };

  const handleAddCourse = async (e) => {
    e?.preventDefault?.();
    const name = newCourse.name.trim();
    const nextErrors = { name: !name, fee: !plan.feeN };
    setErrors(nextErrors);
    if (nextErrors.name || nextErrors.fee) {
      document.getElementById(nextErrors.name ? "course-name" : "course-fee")?.focus();
      return;
    }
    const parsedPrice = plan.monthlyN || plan.feeN;
    const courseKey = determineCourseKey(name);

    // 支払いのある月の金額（キーは今までと同じ "01"〜"12"。外した月は保存しない。端数は最後の月）
    const cleaned = plan.template;

    setSaving(true);
    try {
      const res = await fetch("/api/admin/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name, nameJa: newCourse.nameJa || null, nameEn: newCourse.nameEn || null,
          tuition: plan.feeN,
          courseKey, year: newCourse.year, pricePerMonth: parsedPrice,
          monthlyTemplate: Object.keys(cleaned).length > 0 ? cleaned : null,
          paymentAcademicYear: Number(newCourse.paymentAcademicYear) || null,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      setNewCourse(BLANK_COURSE);
      setIsModalOpen(false);
      setToast(`「${name}」を追加しました`);
      fetchCourses();
    } catch (err) {
      alert("コースの保存に失敗しました: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCourse = async (code) => {
    if (!confirm("このコースを削除してもよろしいですか？")) return;
    try {
      const res = await fetch("/api/admin/courses", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchCourses();
    } catch (err) {
      alert("削除に失敗しました: " + err.message);
    }
  };

  const filteredCourses = activeYear === "All" ? courses : courses.filter((c) => c.year === activeYear);
  const yearLabels = { "1st Year": "1年生", "2nd Year": "2年生", "3rd Year": "3年生" };
  const courseLabel = (c) => (c.nameJa && c.nameEn ? `${c.nameJa} / ${c.nameEn}` : c.name || c.nameJa || c.nameEn || c.courseKey || c.code);

  return (
    <div className="ui-page courses-page">
      <div className="ui-page-head">
        <div>
          <p className="ui-eyebrow">
            {courses.length}コース · 在籍 {courses.reduce((sum, c) => sum + (Number(c.students) || 0), 0)}人
          </p>
          <h1>コース</h1>
        </div>
        <button type="button" className="ui-btn" aria-haspopup="dialog" onClick={openModal}>
          <Icon name="plus" size={18} strokeWidth={2} />
          コースを追加
        </button>
      </div>

      <div className="ui-seg" role="tablist" aria-label="学年">
        {["All", "1st Year", "2nd Year", "3rd Year"].map((y) => (
          <button
            key={y}
            type="button"
            role="tab"
            aria-selected={activeYear === y}
            className="ui-seg-btn"
            onClick={() => setActiveYear(y)}
          >
            {y === "All" ? "すべて" : yearLabels[y]}
          </button>
        ))}
      </div>

      {filteredCourses.length === 0 ? (
        <div className="ui-card ui-empty">コースがありません。</div>
      ) : (
        <div className="courses-grid">
          {filteredCourses.map((c) => {
            const code = c.code || c.id;
            const label = courseLabel(c);
            return (
              <article key={code} className="ui-card courses-card">
                <div className="courses-card-top">
                  <div className="courses-card-title">
                    <h2>
                      <Link href={`/teacher/dashboard/course/${code}`}>{label}</Link>
                    </h2>
                    <p>
                      {yearLabels[c.year] || c.year || "-"} · {c.students ?? 0}人
                    </p>
                  </div>
                  {c.pricePerMonth ? (
                    <span className="ui-chip ui-chip-primary">月額 ¥{Number(c.pricePerMonth).toLocaleString()}</span>
                  ) : null}
                </div>
                <dl className="courses-card-meta">
                  <dt>学費</dt>
                  <dd>{c.tuition ? `¥${Number(c.tuition).toLocaleString()}` : c.fee || "-"}</dd>
                </dl>
                <div className="courses-card-actions">
                  <Link href={`/teacher/dashboard/course/${code}`} className="ui-btn ui-btn-text">学生を見る</Link>
                  <Link href={`/teacher/dashboard/course/${code}/edit`} className="ui-btn ui-btn-text courses-edit-link">編集</Link>
                  <button
                    type="button"
                    className="ui-icon-btn ui-danger"
                    aria-label={`${label}を削除`}
                    onClick={() => handleDeleteCourse(code)}
                  >
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {isModalOpen && (
        <div className="ui-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <form
            className="ui-modal courses-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-course-title"
            onSubmit={handleAddCourse}
            noValidate
          >
            <div className="ui-modal-head">
              <div>
                <h2 id="add-course-title">コースを追加</h2>
                <p className="courses-modal-lead">学生がこのコースに入ると、ここで決めた学費と月額で毎月の支払い予定が作られます。</p>
              </div>
              <button type="button" className="ui-icon-btn courses-modal-close" aria-label="閉じる" onClick={closeModal}>
                <Icon name="close" size={18} strokeWidth={2} />
              </button>
            </div>

            <div className="ui-modal-body">
              {/* コース名 */}
              <div className="ui-field">
                <label className="ui-label" htmlFor="course-name">
                  コース名<span className="ui-required" aria-hidden="true">*</span>
                </label>
                <input
                  id="course-name"
                  className="ui-input"
                  type="text"
                  placeholder="例：Webデザイン科"
                  autoFocus
                  value={newCourse.name}
                  aria-invalid={errors.name ? "true" : "false"}
                  aria-describedby={errors.name ? "course-name-error" : undefined}
                  onChange={(e) => {
                    setNewCourse({ ...newCourse, name: e.target.value });
                    if (errors.name) setErrors({ ...errors, name: false });
                  }}
                />
                {errors.name && (
                  <p id="course-name-error" className="ui-field-error" role="alert">コース名を入力してください</p>
                )}
              </div>

              {/* 学年（学生を自動でコースに入れるときに使う） */}
              <GradeToggle value={newCourse.year} onChange={(year) => setNewCourse({ ...newCourse, year })} />

              {/* 学費・月額・支払いのある月（コース編集と共通の部品） */}
              <CoursePaymentFields
                idPrefix="course"
                fee={newCourse.fee}
                permonth={newCourse.permonth}
                months={newCourse.months}
                overrides={newCourse.overrides}
                feeError={!!errors.fee}
                onChange={(patch) => {
                  setNewCourse((prev) => ({ ...prev, ...patch }));
                  if (errors.fee && "fee" in patch) setErrors((prev) => ({ ...prev, fee: false }));
                }}
              />

              {/* 支払学年 */}
              <div className="ui-field">
                <label className="ui-label" htmlFor="course-pay-year">支払学年</label>
                <input
                  id="course-pay-year"
                  className="ui-input"
                  type="number"
                  placeholder="2025"
                  value={newCourse.paymentAcademicYear ?? ""}
                  onChange={(e) => setNewCourse({ ...newCourse, paymentAcademicYear: Number(e.target.value) || null })}
                />
                <span className="ui-hint">支払いが始まる年度（例: 2025）</span>
              </div>
            </div>

            <div className="ui-modal-foot">
              <button type="button" onClick={closeModal} className="ui-btn ui-btn-secondary">キャンセル</button>
              <button type="submit" className="ui-btn" disabled={saving}>
                {saving ? "追加中…" : "コースを追加"}
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className="ui-toast" role="status">
          <Icon name="check" size={18} strokeWidth={2.2} />
          {toast}
        </div>
      )}
    </div>
  );
}
