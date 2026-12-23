"use client";

import React from "react";
import { THEME_ROWS, useTheme } from "@/lib/theme";
import styles from "./ThemePicker.module.css";

// テーマカラーを選ぶ部品（ハンドオフ §6-1）
// layout="stack": ラベルが上（先生側のポップアップ）
// layout="inline": ラベルが左（学生のプロフィール）
// skip: 出さない行のキー（学生側はサイドバーが無いので "sidebar"）
export default function ThemePicker({ layout = "stack", skip, showHeader = true, title = "テーマカラー" }) {
  const [theme, setColor, reset] = useTheme();
  const rows = THEME_ROWS.filter(([key]) => key !== skip);

  return (
    <div className={`${styles.picker} ${layout === "inline" ? styles.inline : ""}`}>
      {showHeader && (
        <div className={styles.head}>
          {title ? <p className={styles.title}>{title}</p> : <span />}
          <button type="button" className={styles.reset} onClick={reset}>
            元に戻す
          </button>
        </div>
      )}

      {rows.map(([key, label, swatches]) => (
        <div key={key} className={styles.row}>
          <p className={styles.label}>{label}</p>
          <div className={styles.swatches}>
            {swatches.map(([color, name]) => {
              const selected = String(theme[key]).toLowerCase() === color.toLowerCase();
              return (
                <button
                  key={color}
                  type="button"
                  className={`${styles.swatch} ${selected ? styles.selected : ""}`}
                  style={{ background: color }}
                  aria-label={`${label}：${name}`}
                  aria-pressed={selected}
                  title={name}
                  onClick={() => setColor(key, color)}
                />
              );
            })}
            <input
              type="color"
              className={styles.custom}
              aria-label={`${label}を自由に選ぶ`}
              title="自由に選ぶ"
              value={theme[key]}
              onChange={(e) => setColor(key, e.target.value)}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
