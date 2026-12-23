"use client";
import React, { useEffect, useState } from "react";
import Icon from "@/components/Icon";

export default function RecentActivity({ items = [] }) {
  const [liveItems, setLiveItems] = useState([]);

  useEffect(() => {
    if (items && items.length > 0) return;
    let mounted = true;
    (async () => {
      try {
        const res = await fetch("/api/payments?limit=6&orderBy=createdAt");
        if (!res.ok || !mounted) return;
        const payments = await res.json();
        const mapped = payments.map((p) => {
          const t = p.createdAt ? new Date(p.createdAt) : new Date();
          const time = t.toLocaleString("ja-JP");
          const title = (p.receiptBase64 || p.receiptUrl)
            ? `${p.studentId || "unknown"} がレシートをアップロードしました`
            : `${p.studentId || "unknown"} の支払いが登録されました`;
          const detail = `金額: ¥${Number(p.amount || 0).toLocaleString()}  コース: ${p.course || "-"}`;
          return { title, time, detail };
        });
        setLiveItems(mapped);
      } catch (err) {
        console.error("RecentActivity fetch error:", err);
      }
    })();
    return () => { mounted = false; };
  }, [items]);

  const renderItems = items?.length > 0 ? items : liveItems;

  // 見出し・「もっと見る」は親（teacher/dashboard/page.jsx）のカードに置く。
  // 見た目は teacher/dashboard/page.css（.ra-*）。
  if (renderItems.length === 0) {
    return <p className="ra-empty">アクティビティはありません。</p>;
  }

  return (
    <ul className="ra-list">
      {renderItems.map((it, i) => {
        const isApproved = it.verified === true;
        const isRejected = it.status === "却下";
        const isPending = !isApproved && !isRejected;
        const badge = isApproved
          ? { label: "支払い済み" }
          : isRejected
          ? { label: "却下" }
          : it.status
          ? { label: "確認中" }
          : null;
        // 点の色: 承認 / アップロード（確認中）/ 却下 / それ以外
        const kind = isApproved ? "approved" : isRejected ? "rejected" : isPending && it.status ? "upload" : "other";
        return (
          <li key={i} className="ra-item">
            <span className="ra-dot" data-kind={kind} aria-hidden="true" />
            <div className="ra-body">
              <p className="ra-title">{it.title}</p>
              {it.detail && <p className="ra-detail">{it.detail}</p>}
              <p className="ra-meta">
                <span>{it.time}</span>
                {badge && (
                  <span className="ui-chip" data-status={badge.label}>{badge.label}</span>
                )}
              </p>
              {isRejected && (
                <p className="ra-reason">
                  <Icon name="alert" size={14} />
                  却下理由: {it.rejectReason || "理由なし"}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
