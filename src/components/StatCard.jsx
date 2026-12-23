"use client";
import React from "react";
import Icon from "@/components/Icon";

// 先生ダッシュボードの統計カード。見た目は globals.css の ui-* と
// teacher/dashboard/page.css（.td-stat*）で決める。
// strong: 強調カード（背景 --primary）
export default function StatCard({ title, value, unit, note, strong = false }) {
  return (
    <div className={`ui-card td-stat${strong ? " ui-card-strong" : ""}`}>
      <p className="ui-stat-label">{title}</p>
      <p className="ui-stat-value">
        {value}
        {unit ? <span className="td-stat-unit">{unit}</span> : null}
      </p>
      {note ? (
        strong ? (
          <p className="ui-stat-note">
            <span className="ui-dot" aria-hidden="true" />
            {note}
          </p>
        ) : (
          <p className="ui-stat-note">
            <span className="td-stat-note-link">
              {note}
              <Icon name="chevronRight" size={14} />
            </span>
          </p>
        )
      ) : null}
    </div>
  );
}
