"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import "./review.css";

export default function ReviewPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        // Fetch pending/needs_review + unverified
        const [res1, res2] = await Promise.all([
          fetch(`/api/payments?statusIn=${encodeURIComponent("審査中,要確認")}&limit=200`),
          fetch(`/api/payments?verified=false&limit=200`),
        ]);
        if (!mounted) return;

        const rows = res1.ok ? await res1.json() : [];
        const extras = res2.ok ? await res2.json() : [];
        const seen = new Set(rows.map((r) => r.paymentId || r.id));
        const all = [...rows, ...extras.filter((p) => !seen.has(p.paymentId || p.id))];
        setPayments(all);
      } catch (e) {
        console.error("Review load error", e);
        setError("読み込みに失敗しました");
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, []);

  const filtered = useMemo(() => {
    return payments
      .filter((p) => {
        if (filter === "pending") return p.status === "審査中";
        if (filter === "needs_review") return p.status === "要確認";
        return true;
      })
      .sort((a, b) => Number(b.riskScore || 0) - Number(a.riskScore || 0));
  }, [payments, filter]);

  const decide = async (paymentId, decision) => {
    try {
      const res = await fetch("/api/teacher/payments/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId, decision }),
      });
      if (!res.ok) throw new Error(await res.text() || `HTTP ${res.status}`);
      setPayments((prev) =>
        prev.map((p) =>
          (p.paymentId || p.id) === paymentId
            ? { ...p, status: decision === "approve" ? "承認" : "却下", verified: decision === "approve" }
            : p
        )
      );
    } catch (e) {
      alert(`操作に失敗しました: ${e.message}`);
    }
  };

  return (
    <div className="ui-page reviewPage">
      <div className="ui-page-head">
        <h1>支払審査</h1>
        <div className="ui-field reviewFilter">
          <label className="ui-label" htmlFor="review-filter">フィルター</label>
          <select id="review-filter" className="ui-select" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">全て</option>
            <option value="pending">審査中</option>
            <option value="needs_review">要確認</option>
          </select>
        </div>
      </div>

      {error && <p className="ui-banner ui-banner-error" role="alert">{error}</p>}
      {loading && <p className="ui-banner" role="status">読み込み中…</p>}

      {filtered.length === 0 && !loading && <div className="ui-card ui-empty">対象の支払いがありません。</div>}

      <ul className="reviewList">
        {filtered.map((p) => (
          <li key={p.paymentId || p.id} className="ui-card reviewItem">
            <div className="reviewMain">
              {p.receiptBase64 && (
                <img src={p.receiptBase64} alt={`学生ID ${p.studentId} の領収書`} className="reviewThumb" />
              )}
              <dl className="reviewMeta">
                <div><dt>学生ID</dt><dd>{p.studentId}</dd></div>
                <div><dt>金額</dt><dd className="reviewAmount">¥{Number(p.amount || 0).toLocaleString()}</dd></div>
                <div><dt>ステータス</dt><dd><span className="ui-chip reviewChip" data-review-status={p.status}>{p.status}</span></dd></div>
                <div><dt>月</dt><dd>{p.month || "-"}</dd></div>
              </dl>
            </div>
            <div className="reviewActions">
              <button type="button" className="ui-btn ui-btn-danger" onClick={() => decide(p.paymentId || p.id, "reject")}>
                <Icon name="close" size={16} strokeWidth={2} />
                却下
              </button>
              <button type="button" className="ui-btn" onClick={() => decide(p.paymentId || p.id, "approve")}>
                <Icon name="check" size={16} strokeWidth={2} />
                承認
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
