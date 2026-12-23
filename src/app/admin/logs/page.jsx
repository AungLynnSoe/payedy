"use client";

import React, { useEffect, useState } from "react";
import { useRequireRole } from "@/lib/auth";
import Icon from "@/components/Icon";
import styles from "./page.module.css";

const ACTION_LABELS = {
  LOGIN: "ログイン",
  USER_UPDATE: "ユーザー情報変更",
  ROLE_CREATE: "ロールの追加",
  ROLE_UPDATE: "ロールの権限の変更",
  ROLE_DELETE: "ロールの削除",
  STAFF_ROLE_UPDATE: "ロールの割り当て",
  STAFF_ROLE_REMOVE: "ロールの割り当てを外す",
};

function formatTarget(log) {
  if (!log.targetType) return "-";
  return log.targetId ? `${log.targetType}: ${log.targetId}` : log.targetType;
}

export default function AdminLogsPage() {
  // Only admins/teachers may view this page.
  useRequireRole("teacher");

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ actor: "", action: "", from: "", to: "" });

  const fetchLogs = async (f = filters) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (f.actor) params.set("actor", f.actor);
      if (f.action) params.set("action", f.action);
      if (f.from) params.set("from", f.from);
      if (f.to) params.set("to", f.to);
      const res = await fetch(`/api/admin/logs?${params.toString()}`);
      if (res.ok) setLogs(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="ui-page">
      <header className="ui-page-head">
        <div>
          <p className="ui-eyebrow">管理者</p>
          <h1>操作ログ</h1>
          <p className={styles.lead}>
            管理者のログイン履歴と変更操作を確認できます(生徒のログインは記録対象外です)。
          </p>
        </div>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchLogs();
        }}
        className={`ui-card ${styles.filters}`}
        aria-label="ログの絞り込み"
      >
        <label className={`ui-field ${styles.fieldWide}`}>
          <span className="ui-label">操作者</span>
          <input
            type="text"
            className="ui-input"
            placeholder="メールまたは学籍番号"
            value={filters.actor}
            onChange={(e) => setFilters((f) => ({ ...f, actor: e.target.value }))}
          />
        </label>
        <label className="ui-field">
          <span className="ui-label">種類</span>
          <select
            className="ui-select"
            value={filters.action}
            onChange={(e) => setFilters((f) => ({ ...f, action: e.target.value }))}
          >
            <option value="">すべての種類</option>
            {Object.entries(ACTION_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <label className="ui-field">
          <span className="ui-label">開始日</span>
          <input
            type="date"
            className="ui-input"
            value={filters.from}
            onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
          />
        </label>
        <label className="ui-field">
          <span className="ui-label">終了日</span>
          <input
            type="date"
            className="ui-input"
            value={filters.to}
            onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
          />
        </label>
        <button type="submit" className={`ui-btn ${styles.submit}`}>
          <Icon name="search" size={18} />
          絞り込み
        </button>
      </form>

      <section className={`ui-card ${styles.list}`} aria-label="ログ一覧">
        {loading ? (
          <div className="ui-empty" role="status">読み込み中…</div>
        ) : logs.length === 0 ? (
          <div className="ui-empty">該当するログはありません</div>
        ) : (
          logs.map((log, i) => {
            // 日付ごとの見出し（表示用。前の行と日付が変わったところに出す）
            const day = new Date(log.createdAt).toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
            const prevDay = i > 0
              ? new Date(logs[i - 1].createdAt).toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric", weekday: "short" })
              : null;
            return (
              <React.Fragment key={log.id}>
                {day !== prevDay && <h2 className={styles.day}>{day}</h2>}
                <div className={styles.row}>
                  <time className={styles.time} dateTime={log.createdAt}>
                    {new Date(log.createdAt).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}
                  </time>
                  <span className={`ui-chip ${styles.kind}`} data-action={log.action}>
                    {ACTION_LABELS[log.action] || log.action}
                  </span>
                  <p className={styles.text}>
                    <strong>{log.actorName || log.actor}</strong>
                    {log.actorName ? <span className={styles.actor}> ({log.actor})</span> : null}
                  </p>
                  <span className={styles.target}>{formatTarget(log)}</span>
                </div>
              </React.Fragment>
            );
          })
        )}
      </section>
    </div>
  );
}
