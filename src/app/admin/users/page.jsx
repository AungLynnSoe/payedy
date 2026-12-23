"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import styles from "./page.module.css";

// メールアドレスの形から自動で決まるロールの表示名
const AUTO_LABELS = { student: "学生", teacher: "教員" };
const AUTO = ""; // 「メールから自動」（割り当てなし）

async function send(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "保存できませんでした");
  return data;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [courses, setCourses] = useState([]);
  const [roles, setRoles] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [envAdmins, setEnvAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(""); // 保存中のメールアドレス

  // メールで追加するフォーム
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState("teacher");

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/users").then((r) => r.json()),
      fetch("/api/admin/courses").then((r) => r.json()),
      fetch("/api/admin/roles").then((r) => (r.ok ? r.json() : { roles: [] })),
      fetch("/api/admin/staff").then((r) => (r.ok ? r.json() : { assignments: [], envAdmins: [] })),
    ])
      .then(([usersData, coursesData, rolesData, staffData]) => {
        setUsers(Array.isArray(usersData) ? usersData : []);
        setCourses(Array.isArray(coursesData) ? coursesData : []);
        setRoles(rolesData.roles || []);
        setAssignments(staffData.assignments || []);
        setEnvAdmins(staffData.envAdmins || []);
      })
      .catch(() => setError("読み込みに失敗しました"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const assignedByEmail = useMemo(() => {
    const map = {};
    for (const a of assignments) map[a.email] = a;
    return map;
  }, [assignments]);
  const roleName = (key) => roles.find((r) => r.key === key)?.name || key;

  // 学生一覧にいない人（メールで追加したスタッフなど）
  const userEmails = useMemo(
    () => new Set(users.map((u) => String(u.email || "").toLowerCase()).filter(Boolean)),
    [users],
  );
  const extraStaff = assignments.filter((a) => !userEmails.has(a.email));
  const extraEnvAdmins = envAdmins.filter((e) => !userEmails.has(e) && !assignedByEmail[e]);

  const saveRole = useCallback(async (email, roleKey) => {
    setError("");
    setBusy(email);
    try {
      const data = roleKey === AUTO
        ? await send("/api/admin/staff", "DELETE", { email })
        : await send("/api/admin/staff", "PUT", { email, roleKey });
      setAssignments(data.assignments || []);
      setEnvAdmins(data.envAdmins || []);
      setToast(roleKey === AUTO ? `${email} をメールから自動に戻しました` : `${email} を「${roleName(roleKey)}」にしました`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roles]);

  const changeCourse = async (studentId, course) => {
    await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, courseId: course }),
    });
    const res = await fetch("/api/admin/users");
    setUsers(await res.json());
  };

  const addByEmail = async (e) => {
    e.preventDefault();
    const email = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("メールアドレスを正しく入力してください");
      return;
    }
    await saveRole(email, newRole);
    setNewEmail("");
  };

  // ロールを選ぶ欄（ADMIN_EMAILS の人は変えられない）
  const roleSelect = ({ email, autoRole, label }) => {
    if (!email) return <span className="ui-muted">メール未登録</span>;
    const lower = email.toLowerCase();
    if (envAdmins.includes(lower)) {
      return (
        <span className={`ui-chip ${styles.role}`} data-role="admin" title="サーバーの設定（ADMIN_EMAILS）で管理者になっています">
          管理者（固定）
        </span>
      );
    }
    const current = assignedByEmail[lower]?.roleKey || AUTO;
    return (
      <select
        className={`ui-select ${styles.roleSelect}`}
        aria-label={`${label} のロール`}
        value={current}
        disabled={busy === lower}
        data-role={current || autoRole}
        onChange={(e) => saveRole(lower, e.target.value)}
      >
        <option value={AUTO}>
          メールから自動{autoRole ? `（${AUTO_LABELS[autoRole] || autoRole}）` : ""}
        </option>
        {roles.map((r) => (
          <option key={r.key} value={r.key}>{r.name}</option>
        ))}
      </select>
    );
  };

  const head = (
    <header className="ui-page-head">
      <div>
        <p className="ui-eyebrow">管理者</p>
        <h1>ユーザー管理</h1>
      </div>
      <div className="ui-page-actions">
        <Link href="/admin/roles" className="ui-btn ui-btn-secondary">
          <Icon name="shield" size={16} />
          権限マスタ
        </Link>
      </div>
    </header>
  );

  if (loading) {
    return (
      <div className="ui-page">
        {head}
        <div className="ui-card ui-empty" role="status">読み込み中…</div>
      </div>
    );
  }

  return (
    <div className="ui-page">
      {head}

      {error && (
        <div className="ui-banner ui-banner-error" role="alert">
          <Icon name="alert" size={18} />
          {error}
        </div>
      )}

      <section className="ui-card ui-card-flush" aria-label="ユーザー一覧">
        <div className="ui-table-wrap">
          <table className={`ui-table ${styles.table}`}>
            <thead>
              <tr>
                <th>ユーザー</th>
                <th>ロール</th>
                <th>コース</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const lower = String(u.email || "").toLowerCase();
                const effective = envAdmins.includes(lower)
                  ? "admin"
                  : assignedByEmail[lower]?.roleKey || u.role;
                return (
                  <tr key={u.studentId}>
                    <td>
                      <div className={styles.user}>
                        <span className={`ui-avatar ${styles.avatar}`} data-role={effective} aria-hidden="true">
                          {String(u.name || u.studentId || "?").charAt(0)}
                        </span>
                        <div className={styles.userText}>
                          <p className={styles.userName}>{u.name || "-"}</p>
                          <p className={styles.userSub}>
                            <span className="ui-num">{u.studentId}</span>
                            {u.email ? <> · {u.email}</> : null}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td>
                      {roleSelect({ email: u.email, autoRole: u.role, label: u.name || u.studentId })}
                    </td>
                    <td>
                      <select
                        className={`ui-select ${styles.courseSelect}`}
                        data-missing={u.role === "student" && !u.courseId ? "true" : undefined}
                        aria-label={`${u.name || u.studentId} のコース`}
                        value={u.courseId || ""}
                        onChange={(e) => changeCourse(u.studentId, e.target.value)}
                      >
                        <option value="">（未設定）</option>
                        {courses.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.name} (
                            {new Intl.NumberFormat("ja-JP", {
                              style: "currency",
                              currency: "JPY",
                            }).format(c.tuition)}
                            )
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="ui-card" aria-labelledby="staff-title">
        <div className="ui-card-head">
          <div>
            <h2 id="staff-title" className="ui-section-title">スタッフ（メールで追加）</h2>
            <p className={`ui-muted ${styles.help}`}>
              上の一覧にいない先生・事務の人に、メールアドレスでロールを割り当てます。次にログインしたとき（ログイン中なら1分以内）に反映されます。
            </p>
          </div>
        </div>

        <form className={styles.addForm} onSubmit={addByEmail}>
          <label className="ui-field">
            <span className="ui-label">メールアドレス</span>
            <input
              className="ui-input"
              type="email"
              value={newEmail}
              placeholder="example@school.jp"
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </label>
          <label className="ui-field">
            <span className="ui-label">ロール</span>
            <select className="ui-select" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
              {roles.map((r) => (
                <option key={r.key} value={r.key}>{r.name}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="ui-btn ui-btn-primary" disabled={!newEmail.trim() || Boolean(busy)}>
            <Icon name="plus" size={16} />
            追加
          </button>
        </form>

        {extraStaff.length + extraEnvAdmins.length > 0 ? (
          <ul className={styles.staffList}>
            {extraEnvAdmins.map((email) => (
              <li key={email} className={styles.staffRow}>
                <span className={styles.staffEmail}>{email}</span>
                {roleSelect({ email, label: email })}
              </li>
            ))}
            {extraStaff.map((a) => (
              <li key={a.email} className={styles.staffRow}>
                <span className={styles.staffEmail}>{a.email}</span>
                {roleSelect({ email: a.email, label: a.email })}
                <button
                  type="button"
                  className="ui-btn ui-btn-danger ui-btn-sm"
                  disabled={busy === a.email}
                  onClick={() => saveRole(a.email, AUTO)}
                >
                  外す
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={`ui-muted ${styles.help}`}>まだ追加されていません。</p>
        )}
      </section>

      {toast && (
        <div className="ui-toast" role="status">
          <Icon name="check" size={18} />
          {toast}
        </div>
      )}
    </div>
  );
}
