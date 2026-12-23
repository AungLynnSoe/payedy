"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import styles from "./page.module.css";

async function send(method, body) {
  const res = await fetch("/api/admin/roles", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorText(res.status, data.error, "保存できませんでした"));
  return data;
}

// エラーの文（サーバーが理由を返さないときも、何が起きたか分かるように）
function errorText(status, message, fallback) {
  if (message === "unauthorized") return "ログインし直してください";
  if (message === "forbidden") return "この操作をする権限がありません";
  if (message) return message;
  if (status >= 500) {
    return `${fallback}（サーバーのエラー ${status}）。データベースを変えたあとなら、開発サーバー（yarn dev）を再起動してください`;
  }
  return `${fallback}（${status}）`;
}

const sameSet = (a, b) => a.length === b.length && a.every((k) => b.includes(k));

// 権限マスタ: ロール（列）× 権限（行）のチェック表
export default function RolesPage() {
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [draft, setDraft] = useState({}); // { roleKey: [権限キー] } 保存前の変更
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // ロールを追加するフォーム
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKey, setNewKey] = useState("");
  const [copyFrom, setCopyFrom] = useState("teacher");

  const applyRoles = (list) => {
    setRoles(list);
    setDraft(Object.fromEntries(list.map((r) => [r.key, r.permissions])));
  };

  useEffect(() => {
    fetch("/api/admin/roles")
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(errorText(r.status, data.error, "読み込みに失敗しました"));
        applyRoles(data.roles || []);
        setPermissions(data.permissions || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  // 学生は権限なしで固定なので、表には出さない（ユーザー管理では選べる）
  const matrixRoles = useMemo(() => roles.filter((r) => r.key !== "student"), [roles]);

  const changed = useMemo(
    () => roles.filter((r) => !r.locked && !sameSet(draft[r.key] || [], r.permissions)),
    [roles, draft],
  );

  const toggle = (roleKey, permKey) => {
    setDraft((d) => {
      const cur = d[roleKey] || [];
      return {
        ...d,
        [roleKey]: cur.includes(permKey) ? cur.filter((k) => k !== permKey) : [...cur, permKey],
      };
    });
  };

  const save = async () => {
    setError("");
    setSaving(true);
    try {
      let last = null;
      for (const r of changed) {
        last = await send("PUT", { key: r.key, permissions: draft[r.key] });
      }
      if (last) applyRoles(last.roles);
      setToast("権限を保存しました（ログイン中の人には1分以内に反映されます）");
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const addRole = async (e) => {
    e.preventDefault();
    setError("");
    const key = newKey.trim().toLowerCase();
    const dup = roles.find((r) => r.key === key);
    if (dup) {
      setError(`ID「${key}」は「${dup.name}」で使っています。別の ID にしてください（名前を変えたいだけなら、ロール名の横の鉛筆から）`);
      return;
    }
    if (!/^[a-z][a-z0-9_-]{1,31}$/.test(key)) {
      setError("ID は半角英小文字で始まる2〜32文字（英数字・-・_）にしてください");
      return;
    }
    setSaving(true);
    try {
      const base = roles.find((r) => r.key === copyFrom);
      const data = await send("POST", {
        key: newKey.trim().toLowerCase(),
        name: newName.trim(),
        permissions: base ? draft[base.key] || base.permissions : [],
      });
      applyRoles(data.roles);
      setToast(`「${newName.trim()}」を追加しました`);
      setNewName("");
      setNewKey("");
      setAdding(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const renameRole = async (role) => {
    const name = window.prompt(`「${role.name}」の新しい名前`, role.name);
    if (name == null || !name.trim() || name.trim() === role.name) return;
    setError("");
    try {
      const data = await send("PUT", { key: role.key, name: name.trim() });
      // まだ保存していないチェックの変更は残す
      setRoles(data.roles);
      setToast(`「${name.trim()}」に変えました`);
    } catch (e) {
      setError(e.message);
    }
  };

  const removeRole = async (role) => {
    if (!window.confirm(`ロール「${role.name}」を削除しますか？`)) return;
    setError("");
    try {
      const data = await send("DELETE", { key: role.key });
      applyRoles(data.roles);
      setToast(`「${role.name}」を削除しました`);
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="ui-page">
      <header className="ui-page-head">
        <div>
          <p className="ui-breadcrumb">
            <Link href="/admin/users">ユーザー管理</Link> / 権限マスタ
          </p>
          <h1>権限マスタ</h1>
          <p className={`ui-muted ${styles.lead}`}>
            ロールごとに、できる操作を決めます。誰にどのロールを付けるかは「ユーザー管理」で選びます。
          </p>
        </div>
        <div className="ui-page-actions">
          <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setAdding((v) => !v)}>
            <Icon name="plus" size={16} />
            ロールを追加
          </button>
          <button
            type="button"
            className="ui-btn ui-btn-primary"
            disabled={changed.length === 0 || saving}
            onClick={save}
          >
            <Icon name="check" size={16} />
            {saving ? "保存中…" : changed.length ? `変更を保存（${changed.length}）` : "保存"}
          </button>
        </div>
      </header>

      {error && (
        <div className="ui-banner ui-banner-error" role="alert">
          <Icon name="alert" size={18} />
          {error}
        </div>
      )}

      {adding && (
        <form className={`ui-card ${styles.addForm}`} onSubmit={addRole} aria-label="ロールを追加">
          <label className="ui-field">
            <span className="ui-label">ロール名</span>
            <input
              className="ui-input"
              value={newName}
              placeholder="例：事務"
              onChange={(e) => setNewName(e.target.value)}
              autoFocus
            />
          </label>
          <label className="ui-field">
            <span className="ui-label">ID（半角英小文字）</span>
            <input
              className="ui-input"
              value={newKey}
              placeholder="例：office"
              pattern="[a-z][a-z0-9_\-]{1,31}"
              onChange={(e) => setNewKey(e.target.value)}
            />
          </label>
          <label className="ui-field">
            <span className="ui-label">最初の権限</span>
            <select className="ui-select" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
              <option value="">なし</option>
              {matrixRoles.map((r) => (
                <option key={r.key} value={r.key}>{r.name}と同じ</option>
              ))}
            </select>
          </label>
          <div className={styles.addActions}>
            <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setAdding(false)}>
              やめる
            </button>
            <button type="submit" className="ui-btn ui-btn-primary" disabled={!newName.trim() || !newKey.trim() || saving}>
              追加
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="ui-card ui-empty" role="status">読み込み中…</div>
      ) : (
        <section className="ui-card ui-card-flush" aria-label="ロールと権限">
          <div className="ui-table-wrap">
            <table className={`ui-table ${styles.matrix}`}>
              <thead>
                <tr>
                  <th scope="col">権限</th>
                  {matrixRoles.map((r) => (
                    <th key={r.key} scope="col" className={styles.roleHead}>
                      <span className={styles.roleName}>
                        {r.name}
                        <button
                          type="button"
                          className={styles.iconBtn}
                          aria-label={`ロール「${r.name}」の名前を変える`}
                          title="名前を変える"
                          onClick={() => renameRole(r)}
                        >
                          <Icon name="edit" size={13} />
                        </button>
                      </span>
                      <span className={styles.roleMeta}>
                        {r.key === "admin" ? "常にすべて" : r.key === "student" ? "自分のページだけ（固定）" : r.assignedCount ? `${r.assignedCount}人に割り当て` : r.isSystem ? "標準" : "未使用"}
                      </span>
                      {!r.isSystem && (
                        <button
                          type="button"
                          className={styles.deleteBtn}
                          aria-label={`ロール「${r.name}」を削除`}
                          title="削除"
                          onClick={() => removeRole(r)}
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {permissions.map((p) => (
                  <tr key={p.key}>
                    <th scope="row" className={styles.permHead}>
                      <span className={styles.permName}>{p.label}</span>
                      <span className={styles.permDesc}>{p.description}</span>
                    </th>
                    {matrixRoles.map((r) => {
                      const on = (draft[r.key] || []).includes(p.key);
                      const dirty = !r.locked && on !== r.permissions.includes(p.key);
                      return (
                        <td key={r.key} className={styles.cell} data-dirty={dirty ? "true" : undefined}>
                          <input
                            type="checkbox"
                            className={styles.check}
                            checked={on}
                            disabled={r.locked}
                            aria-label={`${r.name}：${p.label}`}
                            onChange={() => toggle(r.key, p.key)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p className={`ui-muted ${styles.note}`}>
        ・「管理者」は常にすべての権限を持ちます（誰も管理できなくなるのを防ぐため）。<br />
        ・「学生」は権限なしで固定です。自分のページとデータだけ見られ、先生のページには入れません。<br />
        ・サーバーの設定 ADMIN_EMAILS に書いたメールアドレスの人は、いつも管理者です。<br />
        ・ロールを割り当てていない人は、メールアドレスの形から「学生」か「教員」になります。
      </p>

      {toast && (
        <div className="ui-toast" role="status">
          <Icon name="check" size={18} />
          {toast}
        </div>
      )}
    </div>
  );
}
