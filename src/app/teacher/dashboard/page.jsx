"use client";
import React, { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import * as XLSX from "xlsx";
import "./page.css";

import Link from "next/link";
import StatCard from "@/components/StatCard";
import RecentActivity from "@/components/RecentActivity";
import Icon from "@/components/Icon";

export default function TeacherDashboard() {
  const { data: session } = useSession();
  const user = session?.user;

  const [courseCount, setCourseCount] = useState(0);
  const [totalPaid, setTotalPaid] = useState(0);
  const [recentPayments, setRecentPayments] = useState([]);
  const [recentLimit, setRecentLimit] = useState(3);
  const [pendingPayments, setPendingPayments] = useState([]);
  const [pendingLoading, setPendingLoading] = useState(true);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [previewUrl, setPreviewUrl] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/courses");
        if (res.ok) {
          const courses = await res.json();
          setCourseCount(courses.length);
        }
      } catch (e) { /* ignore */ }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const paidStatuses = ["支払い済み", "paid", "completed"].map(encodeURIComponent).join(",");
        const res = await fetch(`/api/payments?limit=500`);
        if (res.ok) {
          const payments = await res.json();
          const paidSet = new Set(["支払い済み", "paid", "completed"]);
          const sum = payments.reduce((acc, p) => {
            if (!paidSet.has(p.status)) return acc;
            return acc + (Number(p.amount) || 0);
          }, 0);
          setTotalPaid(sum);
        }
      } catch (e) { /* ignore */ }
    })();
  }, []);

  const fetchRecent = async () => {
    try {
      const res = await fetch(`/api/payments?limit=${recentLimit}&orderBy=createdAt`);
      if (res.ok) setRecentPayments(await res.json());
    } catch (e) { /* ignore */ }
  };

  useEffect(() => {
    fetchRecent();
    const interval = setInterval(fetchRecent, 10000);
    return () => clearInterval(interval);
  }, [recentLimit]);

  const handleExportExcel = async () => {
    if (!selectedMonth) return;
    setDownloading(true);
    try {
      const res = await fetch(`/api/admin/stats?month=${selectedMonth}`);
      if (!res.ok) throw new Error();
      const { students } = await res.json();
      if (!students?.length) { alert("選択した月に未払いの学生はいません。"); return; }
      const [y, m] = selectedMonth.split("-");
      const label = `${y}年${Number(m)}月`;
      const data = students.map((s) => ({
        "コース": s.courseName,
        "学年": s.grade,
        "学生番号": s.studentId,
        "氏名": s.name,
        "未払い月": s.unpaidMonths.join("/"),
        "学費（円）": s.totalFee,
        "支払い済み（円）": s.totalPaid,
        "残り（円）": s.totalRemaining,
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      ws["!cols"] = [22, 10, 12, 14, 26, 14, 14, 14].map((w) => ({ wch: w }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `未払い_${label}`);
      XLSX.writeFile(wb, `未払い一覧_${label}.xlsx`);
    } catch (e) {
      alert("ダウンロードに失敗しました。");
    } finally {
      setDownloading(false);
    }
  };


  const fetchPending = async () => {
    try {
      const res = await fetch("/api/payments?status=確認中&limit=100&orderBy=createdAt");
      if (res.ok) setPendingPayments(await res.json());
    } catch (e) { /* ignore */ }
    finally { setPendingLoading(false); }
  };

  useEffect(() => {
    fetchPending();
    const interval = setInterval(fetchPending, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleApprove = async (paymentId) => {
    await fetch(`/api/payments/${paymentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "approve", approvedBy: user?.name || user?.email }),
    });
    fetchPending();
    fetchRecent();
  };

  const handleReject = async (paymentId) => {
    const reason = rejectReason.trim();
    await fetch(`/api/payments/${paymentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reject", rejectReason: reason }),
    });
    setRejectingId(null);
    setRejectReason("");
    fetchPending();
  };

  const stats = [
    {
      title: "支払い済みの合計",
      value: `¥${totalPaid.toLocaleString()}`,
      note: "支払い一覧を見る",
      link: "/teacher/dashboard/payment",
    },
    {
      title: "コース数",
      value: courseCount,
      unit: "コース",
      note: "コース一覧を見る",
      link: "/teacher/dashboard/course",
    },
  ];

  return (
    <div className="ui-page teacher-dash">
      {/* Receipt preview modal */}
      {previewUrl && (
        <div className="ui-modal-backdrop td-preview" onClick={() => setPreviewUrl(null)}>
          <img src={previewUrl} alt="領収書" className="td-preview-img" />
        </div>
      )}

      <header className="ui-page-head">
        <div>
          <p className="ui-eyebrow">
            {user?.roleName || (user?.isAdmin ? "管理者" : "先生")} · ようこそ、{user?.name || "先生"} さん
          </p>
          <h1>ダッシュボード</h1>
        </div>

        {/* Month selector + Excel download */}
        {(() => {
          const year = new Date().getFullYear();
          const months = Array.from({ length: 12 }, (_, i) => {
            const m = i + 1;
            return { value: `${year}-${String(m).padStart(2, "0")}`, label: `${year}年${m}月` };
          });
          return (
            <div className="ui-page-actions">
              <select
                className="ui-select td-month"
                aria-label="Excel の対象月"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
              >
                {months.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
              <button
                type="button"
                className="ui-btn ui-btn-secondary"
                onClick={handleExportExcel}
                disabled={downloading}
              >
                <Icon name="download" size={18} />
                {downloading ? "作成中..." : "Excel ダウンロード"}
              </button>
            </div>
          );
        })()}
      </header>

      <div className="ui-stats">
        <StatCard title="承認待ち" value={pendingPayments.length} unit="件" strong />
        {stats.map((stat, index) => (
          <Link key={index} href={stat.link} className="td-stat-link">
            <StatCard title={stat.title} value={stat.value} unit={stat.unit} note={stat.note} />
          </Link>
        ))}
      </div>

      <div className="td-columns">
        {/* Pending approvals section */}
        <section className="ui-card ui-card-flush td-pending" aria-labelledby="td-pending-title">
          <div className="ui-card-head">
            <h2 id="td-pending-title" className="ui-section-title">承認待ちの支払い</h2>
            <Link href="/teacher/dashboard/payment" className="td-more">すべて見る</Link>
          </div>

          {pendingLoading ? (
            <div className="ui-empty">読み込み中…</div>
          ) : pendingPayments.length === 0 ? (
            <div className="ui-empty">承認待ちの支払いはありません</div>
          ) : (
            <div className="ui-table-wrap">
              <table className="ui-table td-table">
                <thead>
                  <tr>
                    <th>学生</th>
                    <th>月</th>
                    <th className="ui-amount">金額</th>
                    <th>提出日</th>
                    <th>領収書</th>
                    <th className="td-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingPayments.map((p) => (
                    <React.Fragment key={p.id}>
                      <tr>
                        <td>
                          <Link href={`/student/dashboard/${p.studentId}`} className="td-student">
                            {p.studentId}
                          </Link>
                          {p.course && <p className="td-student-sub">{p.course}</p>}
                        </td>
                        <td>{p.month || "-"}</td>
                        <td className="ui-amount">¥{Number(p.amount || 0).toLocaleString()}</td>
                        <td className="ui-sub">
                          {p.createdAt ? new Date(p.createdAt).toLocaleDateString("ja-JP") : "-"}
                        </td>
                        <td>
                          {p.receiptBase64 ? (
                            <button
                              type="button"
                              className="ui-btn ui-btn-text ui-btn-sm td-receipt"
                              onClick={() => setPreviewUrl(p.receiptBase64)}
                              aria-label={`${p.studentId} の領収書を表示`}
                            >
                              <Icon name="eye" size={16} />
                              表示
                            </button>
                          ) : <span className="ui-muted">なし</span>}
                        </td>
                        <td>
                          <div className="ui-table-actions">
                            <button type="button" className="ui-btn ui-btn-sm" onClick={() => handleApprove(p.paymentId)}>承認</button>
                            <button type="button" className="ui-btn ui-btn-danger ui-btn-sm" onClick={() => { setRejectingId(p.paymentId); setRejectReason(""); }}>却下</button>
                          </div>
                        </td>
                      </tr>
                      {rejectingId === p.paymentId && (
                        <tr className="td-reject-row">
                          <td colSpan={6}>
                            <div className="td-reject">
                              <input
                                type="text"
                                className="ui-input td-reject-input"
                                placeholder="却下理由を入力..."
                                aria-label="却下理由"
                                value={rejectReason}
                                onChange={(e) => setRejectReason(e.target.value)}
                                autoFocus
                              />
                              <button type="button" className="ui-btn ui-btn-danger ui-btn-sm" onClick={() => handleReject(p.paymentId)}>送信</button>
                              <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => setRejectingId(null)}>キャンセル</button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="ui-card td-activity" aria-labelledby="td-activity-title">
          <div className="ui-card-head">
            <h2 id="td-activity-title" className="ui-section-title">最近のアクティビティ</h2>
            <button
              type="button"
              className="ui-btn ui-btn-text ui-btn-sm"
              onClick={() => setRecentLimit((prev) => (prev === 3 ? 20 : 3))}
            >
              {recentLimit === 3 ? "もっと見る" : "閉じる"}
            </button>
          </div>
          <RecentActivity
            items={recentPayments.map((p) => {
              const t = p.createdAt ? new Date(p.createdAt) : new Date();
              const time = t.toLocaleString("ja-JP");
              const title = (p.receiptBase64 || p.receiptUrl)
                ? `${p.studentId || "unknown"} がレシートをアップロードしました`
                : `${p.studentId || "unknown"} の支払いが登録されました`;
              const detail = `金額: ¥${Number(p.amount || 0).toLocaleString()}  コース: ${p.course || "-"}`;
              return { title, time, detail, status: p.status, verified: p.verified, rejectReason: p.rejectReason };
            })}
          />
        </section>
      </div>
    </div>
  );
}
