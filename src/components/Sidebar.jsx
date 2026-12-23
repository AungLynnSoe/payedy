"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import Icon from "./Icon";
import Logout from "./Logout";
import ThemePicker from "./ThemePicker";
import { hasPermission } from "@/lib/permissions";
import styles from "./Sidebar.module.css";

// 先生・管理者の画面の左サイドバー（ハンドオフ §3）
// permission: その権限（権限マスタ）を持つ人にだけ出す
const NAV = [
// short: スマホの下のタブに出す短い名前
  { href: "/teacher/dashboard", label: "ダッシュボード", short: "ホーム", icon: "dashboard", exact: true },
  { href: "/teacher/dashboard/payment", label: "支払い", short: "支払い", icon: "card", permission: "payments.view" },
  { href: "/teacher/dashboard/course", label: "コース", short: "コース", icon: "book", permission: "courses.manage" },
  { href: "/admin/users", label: "ユーザー管理", short: "ユーザー", icon: "users", permission: "users.manage" },
  { href: "/admin/roles", label: "権限マスタ", short: "権限", icon: "shield", permission: "users.manage" },
  { href: "/admin/logs", label: "操作ログ", short: "ログ", icon: "list", permission: "logs.view" },
];

function isActive(pathname, item) {
  if (!pathname) return false;
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(item.href + "/");
}

function initials(name) {
  if (!name) return "?";
  const parts = String(name).trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(name).trim().slice(0, 1).toUpperCase();
}

// サイドバーの幅（右端をドラッグして変えられる。ブラウザに保存する）
const WIDTH_KEY = "payedu.sidebarWidth";
const DEFAULT_WIDTH = 240;
const MIN_WIDTH = 200;
const MAX_WIDTH = 420;
const clampWidth = (w) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(w)));

function useSidebarWidth() {
  const [width, setWidth] = useState(DEFAULT_WIDTH);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem(WIDTH_KEY));
    if (saved) setWidth(clampWidth(saved));
  }, []);

  const save = useCallback((w) => {
    const next = clampWidth(w);
    setWidth(next);
    try {
      window.localStorage.setItem(WIDTH_KEY, String(next));
    } catch (_) {}
  }, []);

  return [width, save];
}

export default function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const user = session?.user;
  const roleLabel = user?.roleName || (user?.isAdmin ? "管理者" : "教員");
  const navItems = NAV.filter((item) => !item.permission || hasPermission(user, item.permission));

  const [width, setWidth] = useSidebarWidth();
  const [dragging, setDragging] = useState(false);
  const asideRef = useRef(null);

  // テーマカラーのポップアップ（外をクリック・Esc で閉じる）
  const [themeOpen, setThemeOpen] = useState(false);
  const themeBtnRef = useRef(null);
  const themePopRef = useRef(null);
  useEffect(() => {
    if (!themeOpen) return;
    const onDown = (e) => {
      if (themePopRef.current?.contains(e.target) || themeBtnRef.current?.contains(e.target)) return;
      setThemeOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setThemeOpen(false);
        themeBtnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [themeOpen]);

  const onPointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onPointerMove = (e) => {
    if (!dragging || !asideRef.current) return;
    const left = asideRef.current.getBoundingClientRect().left;
    setWidth(e.clientX - left);
  };
  const onPointerUp = (e) => {
    if (!dragging) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
  };
  const onKeyDown = (e) => {
    const step = e.shiftKey ? 40 : 16;
    if (e.key === "ArrowRight") { e.preventDefault(); setWidth(width + step); }
    if (e.key === "ArrowLeft") { e.preventDefault(); setWidth(width - step); }
    if (e.key === "Home") { e.preventDefault(); setWidth(MIN_WIDTH); }
    if (e.key === "End") { e.preventDefault(); setWidth(MAX_WIDTH); }
  };

  return (
    <aside
      ref={asideRef}
      className={`${styles.sidebar} ${dragging ? styles.dragging : ""}`}
      style={{ "--sidebar-width": `${width}px` }}
    >
      <div
        className={styles.resizer}
        role="separator"
        aria-orientation="vertical"
        aria-label="サイドバーの幅を変える（ダブルクリックで元に戻す）"
        aria-valuemin={MIN_WIDTH}
        aria-valuemax={MAX_WIDTH}
        aria-valuenow={width}
        tabIndex={0}
        title="ドラッグで幅を変える・ダブルクリックで元に戻す"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => setWidth(DEFAULT_WIDTH)}
        onKeyDown={onKeyDown}
      />
      <Link href="/teacher/dashboard" className={styles.brand}>
        <span className={styles.logo} aria-hidden="true">P</span>
        <span className={styles.brandName}>PayEdu</span>
      </Link>

      <nav aria-label="教員メニュー" className={styles.nav}>
        {navItems.map((item) => {
          const active = isActive(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.navItem} ${active ? styles.active : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <Icon name={item.icon} size={18} className={styles.navIcon} />
              <span className={styles.navLabel}>{item.label}</span>
              <span className={styles.navShort} aria-hidden="true">{item.short}</span>
            </Link>
          );
        })}
      </nav>

      <div className={styles.tools}>
        <button
          ref={themeBtnRef}
          type="button"
          className={styles.navItem}
          aria-expanded={themeOpen}
          aria-controls="theme-popover"
          onClick={() => setThemeOpen((v) => !v)}
        >
          <Icon name="palette" size={18} className={styles.navIcon} />
          <span>テーマカラー</span>
        </button>
        {themeOpen && (
          <div
            ref={themePopRef}
            id="theme-popover"
            role="dialog"
            aria-label="テーマカラー"
            className={styles.themePopover}
          >
            <ThemePicker />
          </div>
        )}
      </div>

      <div className={styles.foot}>
        <div className={styles.user}>
          <span className={styles.avatar} aria-hidden="true">{initials(user?.name)}</span>
          <div className={styles.userText}>
            <span className={styles.userName} title={user?.email || undefined}>
              {user?.name || ""}
            </span>
            <span className={styles.userRole}>{roleLabel}</span>
          </div>
          <Logout variant="icon" />
        </div>
      </div>
    </aside>
  );
}
