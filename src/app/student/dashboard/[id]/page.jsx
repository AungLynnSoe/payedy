"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useSession, signIn } from "next-auth/react";
import styles from "./page.module.css";
import receiptStyles from "@/components/ReceiptList.module.css";
import PaymentSchedule from "@/components/PaymentSchedule";
import { getAcademicYear, getGradeInfo } from "@/lib/academicYear";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Icon from "@/components/Icon";

export default function StudentDashboardIdPage() {
  const { data: session, status } = useSession();
  const params = useParams();
  const routeId = params?.id;
  const router = useRouter();

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [courseInfo, setCourseInfo] = useState(null);
  const [computedTuition, setComputedTuition] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [amount, setAmount] = useState("");
  const [receiptMonth, setReceiptMonth] = useState("");
  const [payments, setPayments] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [prevYearRemaining, setPrevYearRemaining] = useState(null);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [migrating, setMigrating] = useState(false);
  const [newReason, setNewReason] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [isTeacher, setIsTeacher] = useState(false);

  const getStudentId = () =>
    routeId ||
    session?.user?.studentId ||
    String(session?.user?.email || "").split("@")[0];

  const fetchStudent = useCallback(async () => {
    const sid = getStudentId();
    if (!sid) { setLoading(false); return; }
    try {
      const res = await fetch(`/api/students/${sid}`);
      if (res.ok) setStudent(await res.json());
      else setStudent(null);
    } catch (e) { setStudent(null); }
    finally { setLoading(false); }
  }, [routeId, session]);

  const fetchPayments = useCallback(async () => {
    const sid = getStudentId();
    if (!sid) return;
    try {
      const res = await fetch(`/api/payments?studentId=${sid}&orderBy=createdAt`);
      if (res.ok) setPayments(await res.json());
    } catch (e) { /* ignore */ }
  }, [routeId, session]);

  const fetchDiscounts = useCallback(async () => {
    const sid = getStudentId();
    if (!sid) return;
    try {
      const res = await fetch(`/api/students/${sid}/discounts`);
      if (res.ok) setDiscounts(await res.json());
    } catch (e) { /* ignore */ }
  }, [routeId, session]);

  useEffect(() => {
    if (status === "unauthenticated") { setLoading(false); return; }
    if (status !== "authenticated") return;

    const role = session?.user?.role;
    const isTeacherUser = role === "teacher" || session?.user?.isAdmin;
    setIsTeacher(isTeacherUser);

    // 学生は自分のページ以外にアクセスできない
    if (!isTeacherUser && routeId) {
      const ownId = session?.user?.studentId || String(session?.user?.email || "").split("@")[0].toLowerCase();
      if (ownId && ownId !== routeId) {
        router.replace(`/student/dashboard/${ownId}`);
        return;
      }
    }

    fetchStudent();
    fetchPayments();
    fetchDiscounts();
    const interval = setInterval(() => { fetchStudent(); fetchPayments(); fetchDiscounts(); }, 10000);
    return () => clearInterval(interval);
  }, [fetchStudent, fetchPayments, fetchDiscounts, status]);

  useEffect(() => {
    if (!student?.courseId) { setCourseInfo(null); setComputedTuition(null); return; }
    (async () => {
      try {
        const gradeEN = student.gradeEN || null;
        const gradeJP = student.gradeJP || null;
        // courseKey ("web") is used for filtering, courseId may be the full code ("web-3rd-year")
        const ck = student.courseKey || student.courseId;
        const queries = [
          `/api/courses?code=${encodeURIComponent(student.courseId)}`,
          gradeEN ? `/api/courses?courseKey=${encodeURIComponent(ck)}&year=${encodeURIComponent(gradeEN)}` : null,
          gradeJP ? `/api/courses?courseKey=${encodeURIComponent(ck)}&year=${encodeURIComponent(gradeJP)}` : null,
          `/api/courses?courseKey=${encodeURIComponent(ck)}`,
        ].filter(Boolean);
        for (const url of queries) {
          const res = await fetch(url);
          if (res.ok) {
            const list = await res.json();
            if (list.length) {
              const c = list[0];
              setCourseInfo({ id: c.id || c.code, name: c.name || "未設定", pricePerMonth: Number(c.pricePerMonth) || null, totalFee: Number(c.fee) || Number(c.tuition) || null, year: c.year, monthlyTemplate: c.monthlyTemplate, paymentAcademicYear: c.paymentAcademicYear });
              setComputedTuition(Number(c.fee) || Number(c.tuition) || Number(c.pricePerMonth) || null);
              return;
            }
          }
        }
        setCourseInfo(null); setComputedTuition(null);
      } catch (e) { setCourseInfo(null); setComputedTuition(null); }
    })();
  }, [student?.courseId, student?.grade, student?.gradeJP]);

  useEffect(() => {
    if (!student?.studentId) return;
    let mounted = true;
    (async () => {
      try {
        const today = new Date();
        const academicYear = getAcademicYear(today);
        const code = parseInt(String(student.studentId).slice(1, 3), 10);
        let ey = 2000 + (Number.isFinite(code) ? code : 0);
        if (ey > academicYear) ey -= 100;
        const { gradeNum } = getGradeInfo(student.entranceYear || ey, today);
        if (gradeNum < 2) { if (mounted) setPrevYearRemaining(0); return; }
        const res = await fetch(`/api/students/${student.studentId}/schedules`);
        if (!res.ok || !mounted) return;
        const docs = await res.json();
        const prev = academicYear - 1;
        const prevDocs = docs.filter((d) => typeof d.month === "string" && d.month.startsWith(`${prev}-`));
        const due = prevDocs.reduce((s, d) => s + (Number(d.dueAmount) || 0), 0);
        const paid = prevDocs.reduce((s, d) => s + (Number(d.paidAmount) || 0), 0);
        if (mounted) setPrevYearRemaining(Math.max(due - paid, 0));
      } catch (e) { if (mounted) setPrevYearRemaining(null); }
    })();
    return () => { mounted = false; };
  }, [student?.studentId, student?.entranceYear]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") setLightboxSrc(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleReceiptUpload = async (targetMonth) => {
    if (!targetMonth) return alert("対象月を選択してください。");
    if (!file || !student) return alert("ファイルを選択してください。");
    const numericAmount = Number(String(amount).replace(/[^0-9.-]/g, ""));
    if (!numericAmount || numericAmount <= 0) return alert("有効な金額を入力してください");
    setUploading(true);
    try {
      const toBase64 = (f) => new Promise((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(f);
      });
      const base64Data = await toBase64(file);
      const res = await fetch("/api/payments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.studentId, course: student.courseId || "未設定", receiptBase64: base64Data, amount: numericAmount, paymentMethod: "銀行振込", status: "支払い済み", month: targetMonth || student.startMonth || new Date().toISOString().slice(0, 7) }),
      });
      if (!res.ok) throw new Error("upload failed");
      alert("支払い情報を保存しました！");
      setFile(null); setAmount(""); setPreviewUrl(null);
      fetchPayments();
    } catch (err) { alert("アップロードに失敗しました。"); }
    finally { setUploading(false); }
  };

  const handleDeletePayment = async (paymentId) => {
    if (!paymentId || !confirm("この支払い履歴を削除してもよろしいですか？")) return;
    const res = await fetch(`/api/payments/${paymentId}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) setPayments((prev) => prev.filter((p) => (p.paymentId || p.id) !== paymentId));
    else alert("削除に失敗しました。");
  };

  const handleApprovePayment = async (paymentId) => {
    const res = await fetch(`/api/payments/${paymentId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "approve", approvedBy: { name: session?.user?.name, email: session?.user?.email } }),
    }).catch(() => null);
    if (res?.ok) fetchPayments();
    else alert("承認に失敗しました。");
  };

  const handleRejectPayment = async (paymentId) => {
    const reason = prompt("却下理由を入力してください（省略可）");
    if (reason === null) return;
    const res = await fetch(`/api/payments/${paymentId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reject", rejectReason: reason, rejectedBy: { name: session?.user?.name, email: session?.user?.email } }),
    }).catch(() => null);
    if (res?.ok) fetchPayments();
    else alert("却下に失敗しました。");
  };

  const handleRevertPayment = async (paymentId) => {
    if (!confirm("この承認を取り消して「確認中」に戻しますか？")) return;
    const res = await fetch(`/api/payments/${paymentId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revert" }),
    }).catch(() => null);
    if (res?.ok) fetchPayments();
    else alert("取り消しに失敗しました。");
  };

  const handleAddDiscount = async () => {
    if (!student?.studentId) return alert("学生情報が見つかりません。");
    const reason = String(newReason || "").trim();
    const amountNum = Number(newAmount);
    if (!reason) return alert("割引理由を入力してください。");
    if (isNaN(amountNum) || amountNum < 0) return alert("割引額は正の数値で入力してください。");
    if (discounts.length >= 5) return alert("割引レコードは最大5件です。");
    try {
      const res = await fetch(`/api/students/${student.studentId}/discounts`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amountNum, reason }),
      });
      if (!res.ok) throw new Error();
      setNewReason(""); setNewAmount("");
      fetchDiscounts();
    } catch (e) { alert("割引追加に失敗しました。"); }
  };

  const handleMigrateYear = async () => {
    if (!student?.studentId) return alert("学生情報が見つかりません。");
    if (!confirm("未払い残高を次年度に移行します。実行してよろしいですか？")) return;
    const defaultFrom = new Date().getFullYear() - 1;
    const raw = prompt(`移行元の年を入力してください（例: ${defaultFrom}）。`, String(defaultFrom));
    const fromYear = raw ? Number(raw) : defaultFrom;
    if (!fromYear || isNaN(fromYear)) return alert("有効な年を入力してください。");
    try {
      setMigrating(true);
      const res = await fetch("/api/admin/migrate-year", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.studentId, fromYear }),
      });
      const data = await res.json();
      if (data.migrated) alert(`移行完了: ${data.addedAmount} 円を移行しました。`);
      else alert(`移行なし: ${data.reason || "未払い残高なし"}`);
    } catch (e) { alert("移行に失敗しました。"); }
    finally { setMigrating(false); }
  };

  if (status === "unauthenticated") return (
    <div className="ui-page">
      <section className={`ui-card ${styles.center}`}>
        <h2 className="ui-section-title">サインインしてください</h2>
        <button className="ui-btn" onClick={() => signIn()}>サインイン</button>
      </section>
    </div>
  );

  const baseTotal = Number(courseInfo?.totalFee ?? courseInfo?.pricePerMonth ?? computedTuition ?? student?.totalFees ?? 0);
  const totalDiscount = discounts.reduce((s, d) => s + (Number(d.amount) || 0), 0);
  const total = Math.max(baseTotal - totalDiscount, 0);
  const paid = payments.filter((p) => p.verified === true).reduce((s, p) => s + (Number(p.amount) || 0), 0) || Number(student?.paidAmount || 0);
  const remaining = Math.max(total - paid + (prevYearRemaining || 0), 0);
  const progress = total ? Math.min((paid / total) * 100, 100) : 0;

  return (
    <div className="ui-page">
      {/* パンくず（先生用） */}
      {isTeacher && (
        <nav aria-label="パンくずリスト" className={`ui-breadcrumb ${styles.breadcrumb}`}>
          <Link href="/teacher/dashboard/course">コース</Link>
          <span aria-hidden="true">/</span>
          {student?.courseId && (
            <>
              <Link href={`/teacher/dashboard/course/${encodeURIComponent(student.courseId)}`}>
                {courseInfo?.name ?? student?.courseKey ?? student.courseId}
              </Link>
              <span aria-hidden="true">/</span>
            </>
          )}
          <span aria-current="page">{student?.name || "学生の詳細"}</span>
        </nav>
      )}

      {/* 学生のカード */}
      <section className={`ui-card ${styles.profileCard}`}>
        <div className={styles.avatarCircle} aria-hidden="true">
          {(student?.name || session?.user?.name || "?").charAt(0).toUpperCase()}
        </div>
        <div className={styles.profileInfo}>
          <h1 className={styles.profileName}>{student?.name || session?.user?.name || "未設定"}</h1>
          <p className={styles.profileMeta}>
            <span>{courseInfo?.name ?? student?.courseKey ?? "未設定"}</span>
            {student?.gradeJP && <span>{student.gradeJP}</span>}
            <span className="ui-num">{student?.studentId || routeId}</span>
            {student?.email && <span>{student.email}</span>}
          </p>
        </div>
        {isTeacher && (
          <div className={styles.profileActions}>
            <a href="#discount" className="ui-btn ui-btn-secondary" onClick={() => setActiveTab("overview")}>
              <Icon name="tag" />割引を追加
            </a>
            <button className="ui-btn ui-btn-secondary" onClick={handleMigrateYear} disabled={migrating}>
              <Icon name="arrowRight" />{migrating ? "移行中..." : "次の年度へ移行"}
            </button>
          </div>
        )}
      </section>

      {/* 3つのカード */}
      <div className="ui-stats">
        <article className="ui-card">
          <p className="ui-stat-label">学費合計</p>
          <p className={`ui-stat-value ${styles.statValue}`}>¥{total.toLocaleString()}</p>
          <p className="ui-stat-note">割引 ¥{totalDiscount.toLocaleString()}</p>
        </article>
        <article className="ui-card">
          <p className="ui-stat-label">支払い済み</p>
          <p className={`ui-stat-value ${styles.statValue} ${styles.paid}`}>¥{paid.toLocaleString()}</p>
          <p className="ui-stat-note">{progress.toFixed(1)}% 支払い済み</p>
        </article>
        <article className="ui-card ui-card-strong">
          <p className="ui-stat-label">残額</p>
          <p className={`ui-stat-value ${styles.statValue}`}>¥{remaining.toLocaleString()}</p>
          <div
            className={`ui-progress ${styles.strongProgress}`}
            role="progressbar"
            aria-label="支払いの進み具合"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
          >
            <span style={{ width: `${progress}%` }} />
          </div>
        </article>
      </div>

      {/* タブ */}
      <div className="ui-seg" role="tablist" aria-label="表示の切り替え">
        {["overview","history","upload","profile"].map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            className="ui-seg-btn"
            onClick={() => setActiveTab(tab)}
          >
            {tab === "overview" ? "概要" : tab === "history" ? "毎月の支払い" : tab === "upload" ? "レシートをアップロード" : "プロフィール"}
          </button>
        ))}
      </div>

      {activeTab === "overview" && (
        <>
          {/* Teacher: discount panel */}
          {isTeacher && (
            <section id="discount" className={`ui-card ${styles.discountCard}`}>
              <div className="ui-card-head">
                <h2 className="ui-section-title">割引管理</h2>
              </div>
              {discounts.length > 0 && (
                <ul className={styles.discountList}>
                  {discounts.map((d) => (
                    <li key={d.id} className={styles.discountItem}>
                      <span className={styles.discountReason}>{d.reason}</span>
                      <span className={styles.discountAmt}>−¥{Number(d.amount).toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className={styles.discountForm}>
                <label className={`ui-field ${styles.discountReasonField}`}>
                  <span className="ui-label">割引理由</span>
                  <input className="ui-input" type="text" placeholder="割引理由" value={newReason} onChange={(e) => setNewReason(e.target.value)} />
                </label>
                <label className={`ui-field ${styles.discountAmountField}`}>
                  <span className="ui-label">金額</span>
                  <span className="ui-input-affix">
                    <span aria-hidden="true">¥</span>
                    <input className="ui-input" type="number" placeholder="金額" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} />
                  </span>
                </label>
                <button className="ui-btn" onClick={handleAddDiscount}>
                  <Icon name="plus" />追加
                </button>
              </div>
            </section>
          )}

          {/* Payment history */}
          <section className="ui-card ui-card-flush">
            <div className="ui-card-head">
              <h2 className="ui-section-title">支払い履歴</h2>
            </div>
            {payments.length === 0 ? (
              <p className="ui-empty">支払い履歴がありません</p>
            ) : (
              <div className="ui-table-wrap">
                <table className={`ui-table ${styles.paymentTable}`}>
                  <thead>
                    <tr>
                      <th>日付</th>
                      <th className="ui-amount">金額</th>
                      <th>方法</th>
                      <th>ステータス</th>
                      <th>領収書</th>
                      <th className={styles.thRight}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => {
                      const date = p.createdAt ? new Date(p.createdAt) : new Date();
                      const pid = p.paymentId || p.id;
                      const statusLabel = p.verified ? "承認済み" : p.status === "却下" ? "却下" : "確認中";
                      return (
                        <tr key={pid}>
                          <td>
                            <div className={styles.dateCell}>
                              <span className={styles.dateText}>{date.toLocaleDateString("ja-JP")}</span>
                              <span className={styles.timeText}>{date.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}</span>
                            </div>
                          </td>
                          <td className="ui-amount">¥{Number(p.amount).toLocaleString()}</td>
                          <td className={styles.methodCell}>{p.paymentMethod || "-"}</td>
                          <td>
                            <span className="ui-chip" data-status={statusLabel}>{statusLabel}</span>
                            {p.rejectReason && <div className={styles.rejectReason}>{p.rejectReason}</div>}
                          </td>
                          <td>
                            {p.receiptBase64
                              ? (
                                <button
                                  type="button"
                                  className={styles.thumbBtn}
                                  aria-label="領収書を拡大して表示"
                                  onClick={() => setLightboxSrc(p.receiptBase64)}
                                >
                                  <img src={p.receiptBase64} alt="" className={`${receiptStyles.thumb} ${styles.thumb}`} />
                                </button>
                              )
                              : <span className={styles.noImg}>—</span>}
                          </td>
                          <td>
                            <div className="ui-table-actions">
                              {isTeacher && !p.verified && p.status !== "却下" && (
                                <>
                                  <button className="ui-btn ui-btn-sm" onClick={() => handleApprovePayment(pid)}>承認</button>
                                  <button className="ui-btn ui-btn-danger ui-btn-sm" onClick={() => handleRejectPayment(pid)}>却下</button>
                                </>
                              )}
                              {isTeacher && p.verified && (
                                <button className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => handleRevertPayment(pid)}>取り消し</button>
                              )}
                              {!isTeacher && !p.verified && p.status !== "却下" && (
                                <button className="ui-btn ui-btn-danger ui-btn-sm" onClick={() => handleDeletePayment(pid)}>削除</button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {lightboxSrc && (
            <div className={receiptStyles.modal} onClick={() => setLightboxSrc(null)}>
              <div className={receiptStyles.modalContent} onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className={`${receiptStyles.closeBtn} ${styles.lightboxClose}`}
                  aria-label="閉じる"
                  onClick={() => setLightboxSrc(null)}
                >
                  <Icon name="close" />
                </button>
                <img src={lightboxSrc} alt="領収書" className={receiptStyles.modalImage} />
              </div>
            </div>
          )}
        </>
      )}

      {activeTab === "history" && (
        <section className={`ui-card ${styles.scheduleCard}`}>
          <PaymentSchedule student={student} courseInfo={courseInfo} payments={payments} />
        </section>
      )}

      {activeTab === "upload" && (
        <section className={`ui-card ${styles.uploadCard}`}>
          <div className={styles.uploadHead}>
            <h2 className="ui-section-title">領収書アップロード</h2>
            <p className={styles.uploadSubtitle}>支払いの証明として領収書画像を提出してください</p>
          </div>
          <div className={styles.uploadForm}>
            <label className="ui-field">
              <span className="ui-label">対象月</span>
              <input
                type="month"
                className="ui-input"
                value={receiptMonth}
                onChange={(e) => setReceiptMonth(e.target.value)}
              />
            </label>
            <label className="ui-field">
              <span className="ui-label">支払い金額（円）</span>
              <span className="ui-input-affix">
                <span aria-hidden="true">¥</span>
                <input
                  type="number"
                  className="ui-input"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="例: 86000"
                  min="0"
                />
              </span>
            </label>
            <div className="ui-field">
              <span className="ui-label">領収書画像</span>
              <label className={styles.uploadFileLabel}>
                <input
                  type="file"
                  accept="image/*"
                  className={styles.fileInput}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    setFile(f);
                    setPreviewUrl(f ? URL.createObjectURL(f) : null);
                  }}
                />
                {previewUrl ? (
                  <div className={styles.uploadPreview}>
                    <img src={previewUrl} alt="選択した領収書のプレビュー" className={styles.uploadPreviewImg} />
                    <span className={styles.uploadPreviewName}>{file?.name}</span>
                    <span className={styles.uploadPreviewChange}>クリックして変更</span>
                  </div>
                ) : (
                  <div className={styles.uploadDropArea}>
                    <span className={styles.uploadDropIcon}><Icon name="camera" size={26} /></span>
                    <span className={styles.uploadDropText}>クリックしてファイルを選択</span>
                    <span className={styles.uploadDropHint}>JPG・PNG・GIF 対応</span>
                  </div>
                )}
              </label>
            </div>
            <button
              className="ui-btn ui-btn-lg ui-btn-block"
              onClick={() => handleReceiptUpload(receiptMonth || undefined)}
              disabled={uploading || !file || !amount || !receiptMonth}
            >
              <Icon name="upload" />
              {uploading ? "アップロード中..." : "送信する"}
            </button>
          </div>
        </section>
      )}

      {activeTab === "profile" && (
        <section className={`ui-card ${styles.profilePage}`}>
          <div className={styles.profilePageHead}>
            <div className={styles.profilePageAvatar} aria-hidden="true">
              {session?.user?.image
                ? <img src={session.user.image} alt="" className={styles.profilePageImg} referrerPolicy="no-referrer" />
                : <span>{(student?.name || session?.user?.name || "?").charAt(0).toUpperCase()}</span>
              }
            </div>
            <h2 className={styles.profilePageName}>{student?.name || session?.user?.name || "未設定"}</h2>
          </div>
          <dl className={styles.profileList}>
            {[
              { label: "メールアドレス", value: student?.email || session?.user?.email || "-" },
              { label: "学籍番号", value: student?.studentId || routeId || "未登録" },
              { label: "コース", value: courseInfo?.name ?? student?.courseKey ?? "未設定" },
              { label: "学年", value: student?.gradeJP || "-" },
              { label: "入学年", value: student?.entranceYear ? `${student.entranceYear}年` : "-" },
            ].map(({ label, value }) => (
              <div key={label} className={styles.profileRow}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
