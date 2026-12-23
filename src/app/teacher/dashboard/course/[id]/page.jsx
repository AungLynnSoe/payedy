"use client";

import { useEffect, useState, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import Icon from "@/components/Icon";
import "./detail.css";

function toSafeNumber(v) {
  if (v === null || v === undefined) return 0;
  if (typeof v === "number") return isFinite(v) ? v : 0;
  const n = Number(String(v).trim().replace(/[^0-9.-]+/g, ""));
  return isFinite(n) ? n : 0;
}

export default function CourseDetailPage() {
  const { id } = useParams();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [allUsers, setAllUsers] = useState([]);
  const [paymentsMap, setPaymentsMap] = useState({});
  const [courseDocInfo, setCourseDocInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  // Filter students: match by courseId OR by courseKey+gradeEN (fallback for old/reset records)
  const students = useMemo(() => {
    return allUsers.filter((s) => {
      if (s.courseId === id) return true;
      if (
        courseDocInfo?.courseKey &&
        s.courseKey === courseDocInfo.courseKey &&
        s.gradeEN === courseDocInfo.year
      ) return true;
      return false;
    });
  }, [allUsers, id, courseDocInfo]);

  // Fetch course info
  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const res = await fetch(`/api/courses?code=${encodeURIComponent(id)}`);
        if (res.ok) {
          const list = await res.json();
          if (list.length) setCourseDocInfo(list[0]);
        }
      } catch (e) { /* ignore */ }
    })();
  }, [id]);

  // Fetch all users (filtering is handled by useMemo above)
  const fetchStudents = async () => {
    if (!id) return;
    try {
      const res = await fetch("/api/admin/users");
      if (!res.ok) return;
      const all = await res.json();
      setAllUsers(all);
    } catch (e) {
      console.error("fetchStudents error:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudents();
    const interval = setInterval(fetchStudents, 10000);
    return () => clearInterval(interval);
  }, [id]);

  // Fetch verified payments for each student
  useEffect(() => {
    if (!students.length) return;
    (async () => {
      const pMap = {};
      await Promise.all(
        students.map(async (s) => {
          const sid = s.studentId || s.id;
          try {
            const pRes = await fetch(`/api/payments?studentId=${sid}&limit=200`);
            const payments = pRes.ok ? await pRes.json() : [];
            const verifiedPayments = payments.filter((p) => p.verified === true);
            const totalPaid = verifiedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
            pMap[String(sid)] = { totalPaid, count: verifiedPayments.length };
          } catch (e) { /* ignore */ }
        })
      );
      setPaymentsMap(pMap);
    })();
  }, [students]);

  const handleDeleteStudent = async (studentId) => {
    if (!window.confirm("この学生を削除しますか？")) return;
    try {
      await fetch(`/api/students/${studentId}`, { method: "DELETE" });
      fetchStudents();
    } catch (err) {
      alert("削除に失敗しました。");
    }
  };

  const rowsWithRates = students.map((s) => {
    const sid = s.studentId || s.id;
    const pm = paymentsMap[String(sid)] || { totalPaid: 0, count: 0 };
    const courseFee = toSafeNumber(courseDocInfo?.fee || courseDocInfo?.tuition || 0);
    const totalFeeVal = courseFee > 0 ? courseFee : toSafeNumber(Number(courseDocInfo?.pricePerMonth) * 9 || 0);
    // Use only verified payment totals (never stale student.paidAmount)
    const paidVal = toSafeNumber(pm.totalPaid);
    const discountVal = toSafeNumber(s.discount || 0);
    const discounted = Math.max(totalFeeVal - discountVal, 0);
    const divisor = discounted > 0 ? discounted : totalFeeVal;
    const paymentRate = divisor > 0 ? Math.min(100, Math.max(0, (paidVal / divisor) * 100)) : 0;
    return { s, pm, totalFeeVal, paidVal, paymentRate: Number(paymentRate.toFixed(1)) };
  });

  const displayedRows = rowsWithRates.filter((r) => {
    const q = searchTerm.trim().toLowerCase();
    if (q) {
      const match = (r.s.email || "").toLowerCase().includes(q) || (r.s.studentId || "").toLowerCase().includes(q);
      if (!match) return false;
    }
    if (statusFilter === "paid") return r.paymentRate >= 100;
    if (statusFilter === "unpaid") return r.paymentRate < 100;
    return true;
  });

  const totalCount = rowsWithRates.length;
  const paidCount = rowsWithRates.filter((r) => r.paymentRate >= 100).length;
  const unpaidCount = rowsWithRates.filter((r) => r.paymentRate < 100).length;

  const yearLabels = { "1st Year": "1年生", "2nd Year": "2年生", "3rd Year": "3年生" };
  const courseTitle = courseDocInfo
    ? (courseDocInfo.nameJa && courseDocInfo.nameEn
        ? `${courseDocInfo.nameJa} / ${courseDocInfo.nameEn}`
        : courseDocInfo.name || courseDocInfo.nameJa || courseDocInfo.nameEn || courseDocInfo.courseKey || id)
    : id;
  const courseFeeLabel = courseDocInfo?.tuition || courseDocInfo?.fee;
  const filters = [
    { key: "all", label: "すべて", count: totalCount },
    { key: "paid", label: "完納", count: paidCount },
    { key: "unpaid", label: "未完納", count: unpaidCount },
  ];

  return (
    <div className="ui-page course-detail-page">
      <div>
        <nav aria-label="パンくずリスト" className="ui-breadcrumb course-detail-crumb">
          <Link href="/teacher/dashboard/course">コース</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{courseTitle}</span>
        </nav>
        <div className="ui-page-head">
          <div className="course-detail-title">
            <h1>{courseTitle}</h1>
            <p className="course-detail-meta">
              {courseDocInfo?.year ? `${yearLabels[courseDocInfo.year] || courseDocInfo.year} · ` : ""}
              {totalCount}人
              {courseFeeLabel ? ` · 学費 ¥${Number(courseFeeLabel).toLocaleString()}` : ""}
              {courseDocInfo?.pricePerMonth ? ` · 月額 ¥${Number(courseDocInfo.pricePerMonth).toLocaleString()}` : ""}
            </p>
          </div>
          <div className="ui-page-actions">
            <Link href={`/teacher/dashboard/course/${id}/edit`} className="ui-btn">
              <Icon name="edit" size={18} />
              コースを編集
            </Link>
          </div>
        </div>
      </div>

      <section className="ui-card ui-card-flush">
        <div className="course-detail-toolbar">
          <div className="ui-seg" role="tablist" aria-label="支払いの状態">
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === f.key}
                className="ui-seg-btn"
                onClick={() => setStatusFilter(f.key)}
              >
                {f.label}
                <span className="course-detail-count">{f.count}</span>
              </button>
            ))}
          </div>
          <label className="course-detail-search">
            <Icon name="search" size={16} />
            <span className="course-detail-sr">学生を検索</span>
            <input
              type="search"
              placeholder="メールまたは学生番号で検索"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </label>
        </div>

        {loading && <p className="ui-empty">読み込み中…</p>}

        <div className="ui-table-wrap">
          <table className="ui-table course-detail-table">
            <thead>
              <tr>
                <th>学生</th>
                <th>学生番号</th>
                <th>開始月</th>
                <th className="course-detail-progress-col">支払いの進み具合</th>
                <th><span className="course-detail-sr">操作</span></th>
              </tr>
            </thead>
            <tbody>
              {displayedRows.length === 0 ? (
                <tr><td colSpan="5" className="ui-empty">学生データがありません。</td></tr>
              ) : (
                displayedRows.map((r) => {
                  const s = r.s;
                  const sid = s.studentId || s.id;
                  return (
                    <tr key={sid}>
                      <td>
                        <Link href={`/student/dashboard/${sid}`} className="course-detail-name">{s.name || "-"}</Link>
                        <p className="course-detail-email">{s.email || "-"}</p>
                      </td>
                      <td className="ui-num">{s.studentId || sid}</td>
                      <td>{s.startMonth || "-"}</td>
                      <td>
                        <div className="course-detail-progress" aria-label={`${r.paymentRate.toFixed(1)}% 支払い済み`}>
                          <div className="ui-progress"><span style={{ width: `${r.paymentRate}%` }} /></div>
                          <span className="course-detail-pct">{r.paymentRate.toFixed(1)}%</span>
                        </div>
                      </td>
                      <td>
                        <div className="ui-table-actions">
                          <Link href={`/student/dashboard/${sid}`} className="ui-btn ui-btn-text ui-btn-sm">詳細</Link>
                          <button
                            type="button"
                            className="ui-icon-btn ui-danger course-detail-del"
                            aria-label={`${s.name || s.studentId || sid}を削除`}
                            onClick={() => handleDeleteStudent(sid)}
                          >
                            <Icon name="trash" size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
