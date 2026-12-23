"use client";

import React, { useState, useEffect, useCallback } from "react";
import Img from "next/image";
import Icon from "./Icon";

export default function ReceiptBase64Upload({ studentId, initialMonth }) {
  const [file, setFile] = useState(null);
  const [base64, setBase64] = useState("");
  const [amount, setAmount] = useState("");
  const [month, setMonth] = useState(initialMonth || "");
  const [saving, setSaving] = useState(false);
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState("");

  const fetchPayments = useCallback(async () => {
    if (!studentId) return;
    try {
      const res = await fetch(`/api/payments?studentId=${studentId}&orderBy=createdAt&limit=50`);
      if (res.ok) setPayments(await res.json());
    } catch (e) { /* ignore */ }
  }, [studentId]);

  useEffect(() => {
    fetchPayments();
    const interval = setInterval(fetchPayments, 10000);
    return () => clearInterval(interval);
  }, [fetchPayments]);

  const toBase64 = (f) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(f);
  });

  const handleFileChange = async (e) => {
    setError("");
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith("image/")) { setError("画像ファイルを選択してください"); return; }
    setFile(f);
    try { setBase64(await toBase64(f)); } catch { setError("画像の読み込みに失敗しました"); }
  };

  const handleSave = async () => {
    if (!studentId) { setError("studentId が必要です"); return; }
    const numAmount = Number(amount || 0);
    if (!numAmount || numAmount <= 0) { setError("有効な金額を入力してください"); return; }
    if (!base64) { setError("画像を選択してください"); return; }
    setSaving(true); setError("");
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, amount: numAmount, month: month || new Date().toISOString().slice(0, 7), status: "未払い", receiptBase64: base64 }),
      });
      if (!res.ok) throw new Error("保存に失敗しました");
      const saved = await res.json();
      setFile(null); setBase64(""); setAmount(""); setMonth(initialMonth || "");
      setPayments((prev) => [saved, ...prev]);
    } catch (err) { setError(err.message || "保存に失敗しました"); }
    finally { setSaving(false); }
  };

  return (
    <div className="ui-card" style={{ maxWidth: 720, display: "flex", flexDirection: "column", gap: 18 }}>
      <h4 className="ui-section-title">レシートをアップロード</h4>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, alignItems: "end" }}>
        <label className="ui-field">
          <span className="ui-label">金額</span>
          <span className="ui-input-affix">
            <span aria-hidden="true">¥</span>
            <input className="ui-input" type="number" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </span>
        </label>
        <label className="ui-field">
          <span className="ui-label">支払い月</span>
          <input className="ui-input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <label className="ui-field">
          <span className="ui-label">画像</span>
          <input className="ui-input" type="file" accept="image/*" onChange={handleFileChange} style={{ paddingTop: 10, paddingBottom: 10 }} />
        </label>
        <button type="button" className="ui-btn" onClick={handleSave} disabled={saving}>{saving ? "保存中..." : "保存する"}</button>
      </div>
      {error && <div className="ui-banner ui-banner-error" role="alert"><Icon name="alert" size={18} />{error}</div>}
      <div className="ui-field">
        <span className="ui-label">プレビュー</span>
        <div>
          {base64
            ? <Img src={base64} alt="preview" width={400} height={300} style={{ maxWidth: "100%", height: "auto", borderRadius: "var(--radius)" }} unoptimized />
            : <div className="ui-hint">画像を選択するとここにプレビューされます</div>}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <span className="ui-label">保存済みレシート（この学生）</span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px,1fr))", gap: 12 }}>
          {payments.length === 0 && <div className="ui-hint">まだレシートがありません</div>}
          {payments.map((p) => {
            const statusLabel = p.verified ? "承認済み" : (p.status || "-");
            return (
              <div key={p.paymentId || p.id} style={{ background: "var(--bg-page)", borderRadius: "var(--radius)", padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>¥{Number(p.amount).toLocaleString()}</span>
                  <span className="ui-chip" data-status={statusLabel}>{statusLabel}</span>
                </div>
                <div className="ui-hint">月: {p.month}</div>
                <div>
                  {p.receiptBase64
                    ? <Img src={p.receiptBase64} alt={`receipt`} width={200} height={150} style={{ width: "100%", height: "auto", borderRadius: "var(--radius-sm)" }} unoptimized />
                    : <div className="ui-hint">画像なし</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
