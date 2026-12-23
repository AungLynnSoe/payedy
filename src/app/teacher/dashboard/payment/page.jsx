"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getScheduleMonths, getMonthlyDue, allocatePayments } from "@/lib/paymentAllocation";
import "./page.css";

const YEAR_LABELS = { "1st Year": "1年", "2nd Year": "2年", "3rd Year": "3年", "4th Year": "4年" };

export default function TeacherPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [monthlyTotals, setMonthlyTotals] = useState(new Array(12).fill(0));
  const [studentMap, setStudentMap] = useState({});
  const [selectedCourse, setSelectedCourse] = useState("all");
  const [courses, setCourses] = useState([]);
  const [courseYearRows, setCourseYearRows] = useState([]);
  const [hoverIdx, setHoverIdx] = useState(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch("/api/payments?limit=500&orderBy=createdAt");
        if (!mounted) return;
        if (res.ok) setPayments(await res.json());
      } catch (err) {
        console.error("Payments fetch error:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  // Load students for course fallback mapping
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/admin/users");
        if (res.ok) {
          const users = await res.json();
          const map = {};
          users.forEach((u) => { map[String(u.studentId)] = u; });
          setStudentMap(map);
        }
      } catch (e) { /* ignore */ }
    })();
  }, []);

  // Load courses for per-course/year fee lookup
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/courses");
        if (res.ok) setCourses(await res.json());
      } catch (e) { /* ignore */ }
    })();
  }, []);

  // One row per course+year (so a newly-created course shows up immediately,
  // even before any student is enrolled in it), with expected total (fee ×
  // students) vs. verified paid total for whichever students are enrolled.
  useEffect(() => {
    if (!courses.length) return;

    const studentIdsByGroup = {};
    for (const u of Object.values(studentMap)) {
      if (!u.courseKey) continue;
      const key = `${u.courseKey}::${u.gradeEN || ""}`;
      (studentIdsByGroup[key] ||= []).push(String(u.studentId));
    }

    const paidByStudent = {};
    for (const p of payments) {
      if (!p.verified) continue;
      const sid = String(p.studentId || "");
      paidByStudent[sid] = (paidByStudent[sid] || 0) + (Number(p.amount) || 0);
    }

    const rows = courses.map((course) => {
      const key = `${course.courseKey}::${course.year}`;
      const studentIds = studentIdsByGroup[key] || [];
      const feePerStudent = Number(course.tuition) || Number(course.fee) || 0;
      const studentCount = studentIds.length;
      const expectedTotal = feePerStudent * studentCount;
      const paidTotal = studentIds.reduce((s, sid) => s + (paidByStudent[sid] || 0), 0);
      return {
        key,
        courseName: course.name,
        yearLabel: YEAR_LABELS[course.year] || course.year || "-",
        studentCount,
        expectedTotal,
        paidTotal,
        remaining: Math.max(expectedTotal - paidTotal, 0),
      };
    }).sort((a, b) => a.courseName.localeCompare(b.courseName, "ja") || a.yearLabel.localeCompare(b.yearLabel, "ja"));

    setCourseYearRows(rows);
  }, [studentMap, courses, payments]);

  // Compute monthly totals using the same allocation engine as the admin
  // stats page: a payment fills its target month first, and any amount
  // beyond that month's due spills forward onto later schedule months —
  // instead of piling a whole lump-sum payment onto a single bar.
  useEffect(() => {
    try {
      const months = new Array(12).fill(0);
      if (!courses.length) { setMonthlyTotals(months); return; }

      const paymentsByStudent = {};
      for (const p of payments) {
        if (!p.verified) continue;
        const sid = String(p.studentId || "");
        (paymentsByStudent[sid] ||= []).push(p);
      }

      for (const u of Object.values(studentMap)) {
        if (!u.courseKey) continue;
        const key = `${u.courseKey}::${u.gradeEN || ""}`;
        if (selectedCourse !== "all" && selectedCourse !== key) continue;

        const course = courses.find((c) => c.courseKey === u.courseKey && c.year === u.gradeEN);
        if (!course) continue;

        const year = course.paymentAcademicYear || new Date().getFullYear();
        const courseInfo = {
          pricePerMonth: course.pricePerMonth ? Number(course.pricePerMonth) : null,
          totalFee: Number(course.fee) || Number(course.tuition) || null,
          monthlyTemplate: course.monthlyTemplate || {},
        };
        const scheduleMonths = getScheduleMonths(courseInfo, year);
        const monthlyDueFn = (monthId) => getMonthlyDue(monthId, courseInfo);
        const studentPayments = paymentsByStudent[String(u.studentId)] || [];
        const allocated = allocatePayments(studentPayments, scheduleMonths, monthlyDueFn);

        for (const m of scheduleMonths) {
          const mm = Number(m.slice(5, 7));
          if (mm >= 1 && mm <= 12) months[mm - 1] += allocated[m]?.paid || 0;
        }
      }

      setMonthlyTotals(months);
    } catch (err) {
      console.error("Failed to compute monthly totals:", err);
    }
  }, [payments, selectedCourse, studentMap, courses]);

  const handleDeletePayment = async (paymentId) => {
    if (!paymentId || !confirm("この支払い履歴を削除してもよろしいですか？")) return;
    try {
      const res = await fetch(`/api/payments/${paymentId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete failed");
      setPayments((prev) => prev.filter((p) => (p.paymentId || p.id) !== paymentId));
    } catch (err) {
      alert("削除に失敗しました。");
    }
  };

  const monthLabels = ["1月","2月","3月","4月","5月","6月","7月","8月","9月","10月","11月","12月"];
  const rawMax = Math.max(...monthlyTotals);
  const monthMax = rawMax || 1;
  const maxIdx = rawMax > 0 ? monthlyTotals.indexOf(rawMax) : -1;
  const currentMonthIdx = new Date().getMonth();
  const shortYen = (amt) => (amt >= 10000 ? `${Math.round(amt / 10000).toLocaleString()}万` : `¥${Number(amt).toLocaleString()}`);

  return (
    <div className="ui-page paymentPage">
      <div className="ui-page-head">
        <div>
          <p className="ui-eyebrow">全ての支払い</p>
          <h1>支払い</h1>
        </div>
      </div>

      {loading && <p className="ui-banner" role="status">読み込み中…</p>}

      <section className="ui-card ui-card-flush">
        <div className="ui-card-head">
          <h2 className="ui-section-title">コース別・学年別の入金状況</h2>
        </div>
        {courseYearRows.length === 0 ? (
          <p className="ui-empty">集計中...</p>
        ) : (
          <div className="ui-table-wrap">
            <table className="ui-table courseYearTable">
              <thead>
                <tr>
                  <th>コース</th>
                  <th>学年</th>
                  <th className="ui-amount">人数</th>
                  <th className="ui-amount">予定金額</th>
                  <th className="ui-amount">入金済み</th>
                  <th className="ui-amount">残額</th>
                </tr>
              </thead>
              <tbody>
                {courseYearRows.map((r) => (
                  <tr key={r.key}>
                    <td className="courseName">{r.courseName}</td>
                    <td className="ui-sub">{r.yearLabel}</td>
                    <td className="ui-amount">{r.studentCount}</td>
                    <td className="ui-amount">¥{r.expectedTotal.toLocaleString()}</td>
                    <td className="ui-amount">¥{r.paidTotal.toLocaleString()}</td>
                    <td className={`ui-amount ${r.remaining > 0 ? "remainingUnpaid" : ""}`}>¥{r.remaining.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="ui-card">
        <div className="ui-card-head chartHead">
          <h2 className="ui-section-title">月別の入金額</h2>
          <div className="filterRow">
            <label htmlFor="courseSelect" className="ui-label">コース</label>
            <select id="courseSelect" className="ui-select courseSelect" value={selectedCourse} onChange={(e) => setSelectedCourse(e.target.value)}>
              <option value="all">全てのコース</option>
              {courseYearRows.map((r) => (
                <option key={r.key} value={r.key}>{r.courseName} {r.yearLabel}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="chartScroll">
          <div className="bars">
            {monthlyTotals.map((amt, i) => {
              const h = Math.round((amt / monthMax) * 150);
              const isMax = i === maxIdx;
              const isHover = hoverIdx === i;
              const isCurrent = i === currentMonthIdx;
              return (
                <div
                  key={i}
                  className="barCol"
                  tabIndex={0}
                  aria-label={`${monthLabels[i]} ¥${Number(amt || 0).toLocaleString()}`}
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onFocus={() => setHoverIdx(i)}
                  onBlur={() => setHoverIdx(null)}
                >
                  <div className="barStack">
                    {amt > 0 && <div className={`barCapValue ${isMax ? "barCapMax" : ""}`}>{shortYen(amt)}</div>}
                    <div className={`bar ${isCurrent ? "barCurrent" : ""} ${isHover ? "barHover" : ""}`} style={{ height: Math.max(6, h) }}>
                      {isHover && (
                        <div className="barTooltip" role="tooltip">¥{Number(amt || 0).toLocaleString()}</div>
                      )}
                    </div>
                  </div>
                  <div className={`barMonth ${isCurrent ? "barMonthCurrent" : ""}`}>{monthLabels[i]}</div>
                </div>
              );
            })}
          </div>
        </div>
        <p className="chartLegend">
          <span className="legendSwatch" aria-hidden="true" />今月
        </p>
      </section>
    </div>
  );
}
