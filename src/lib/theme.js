"use client";

// テーマカラー（ハンドオフ §6-1）
// 選んだ色はブラウザ（localStorage）に保存し、CSS 変数を上書きしてすべての画面に反映する。
// 計算方法はデザインの試作（design-reference/Teacher.dc.html）と同じ。

import { useCallback, useEffect, useState } from "react";

export const THEME_KEY = "payedu-theme"; // 選んだ色 { primary, accent, sidebar, bg }
export const THEME_VARS_KEY = "payedu-theme-vars"; // 計算済みの CSS 変数（ページを開いた瞬間に当てるため）
const CHANGE_EVENT = "payedu-theme-change";

export const DEFAULT_THEME = {
  primary: "#0F5E59",
  accent: "#F2B33D",
  sidebar: "#16211E",
  bg: "#F3F4EF",
};

// 行: [キー, ラベル, [[色, 名前], ...]]
export const THEME_ROWS = [
  ["sidebar", "サイドバー", [["#16211E", "深緑の黒"], ["#0F172A", "紺"], ["#2A2238", "紫"], ["#FFFFFF", "白"]]],
  ["primary", "メインカラー", [["#0F5E59", "深緑"], ["#2563EB", "青"], ["#7C3AED", "紫"], ["#B4462E", "赤茶"]]],
  ["accent", "差し色", [["#F2B33D", "黄色"], ["#F472B6", "ピンク"], ["#34D399", "緑"], ["#38BDF8", "水色"]]],
  ["bg", "背景", [["#F3F4EF", "生成り"], ["#F8FAFC", "薄いグレー"], ["#FFF8F1", "クリーム"], ["#FFFFFF", "白"]]],
];

/* ─── 色の計算 ─── */
function rgb(h) {
  h = String(h || "").replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  let n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) n = 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function hex(a) {
  return "#" + a.map((v) => {
    v = Math.max(0, Math.min(255, Math.round(v)));
    return (v < 16 ? "0" : "") + v.toString(16);
  }).join("");
}
function mix(a, b, t) {
  const x = rgb(a);
  const y = rgb(b);
  return hex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t));
}
function lum(h) {
  const c = rgb(h).map((v) => {
    v = v / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
// その色の上に乗せる文字色（白と黒のうち、コントラストが高い方）
function onColor(h) {
  const L = lum(h);
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.0657 ? "#FFFFFF" : "#1B2421";
}
function rgba(h, a) {
  const [r, g, b] = rgb(h);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// 選んだ4色から、上書きする CSS 変数をすべて作る
export function themeToVars(theme) {
  const t = { ...DEFAULT_THEME, ...(theme || {}) };
  const pw = onColor(t.primary) === "#FFFFFF";
  const sw = onColor(t.sidebar) === "#FFFFFF";
  const tint = sw ? "#FFFFFF" : "#000000";
  return {
    "--primary": t.primary,
    "--primary-dark": mix(t.primary, "#000000", 0.25),
    "--primary-light": mix(t.primary, "#FFFFFF", 0.88),
    "--primary-ring": rgba(t.primary, 0.22),
    "--on-primary": onColor(t.primary),
    "--on-primary-sub": pw ? "rgba(255, 255, 255, 0.82)" : "rgba(27, 36, 33, 0.75)",
    "--accent": t.accent,
    "--on-accent": onColor(t.accent),
    "--sidebar": t.sidebar,
    "--sidebar-active": mix(t.sidebar, tint, 0.08),
    "--sidebar-line": mix(t.sidebar, tint, 0.13),
    "--sidebar-text": sw ? "#C9D2CE" : "#3F4A45",
    "--sidebar-muted": sw ? "#A9B5B0" : "#5F6A65",
    "--sidebar-strong": sw ? "#FFFFFF" : "#1B2421",
    "--bg-page": t.bg,
  };
}

/* ─── 保存と反映 ─── */
function readSaved() {
  try {
    return JSON.parse(window.localStorage.getItem(THEME_KEY) || "{}") || {};
  } catch (_) {
    return {};
  }
}

function applyVars(vars) {
  const root = document.documentElement;
  for (const k of Object.keys(themeToVars(DEFAULT_THEME))) root.style.removeProperty(k);
  if (vars) for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
}

export function applySavedTheme() {
  const saved = readSaved();
  applyVars(Object.keys(saved).length ? themeToVars(saved) : null);
}

function save(next) {
  try {
    if (next && Object.keys(next).length) {
      const vars = themeToVars(next);
      window.localStorage.setItem(THEME_KEY, JSON.stringify(next));
      window.localStorage.setItem(THEME_VARS_KEY, JSON.stringify(vars));
      applyVars(vars);
    } else {
      window.localStorage.removeItem(THEME_KEY);
      window.localStorage.removeItem(THEME_VARS_KEY);
      applyVars(null);
    }
  } catch (_) {}
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// 画面で使うフック: [今の4色, 1色を変える, 元に戻す]
export function useTheme() {
  const [theme, setThemeState] = useState(DEFAULT_THEME);

  useEffect(() => {
    const sync = () => setThemeState({ ...DEFAULT_THEME, ...readSaved() });
    const onStorage = (e) => {
      if (!e || e.key === THEME_KEY || e.key === null) {
        applySavedTheme(); // 別のタブで変えたときも反映
        sync();
      }
    };
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setColor = useCallback((key, value) => {
    save({ ...readSaved(), [key]: value });
  }, []);

  const reset = useCallback(() => save(null), []);

  return [theme, setColor, reset];
}
