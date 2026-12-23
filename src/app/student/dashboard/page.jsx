"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useSession, signIn } from "next-auth/react";
import { getAcademicYear, getGradeInfo } from "@/lib/academicYear";
import styles from "./page.module.css";
import receiptStyles from "@/components/ReceiptList.module.css";
import PaymentSchedule from "@/components/PaymentSchedule";
import Icon from "@/components/Icon";
import Logout from "@/components/Logout";
import ThemePicker from "@/components/ThemePicker";

// 下タブのラベルとアイコン（見た目だけ。タブの state は activeTab のまま）
const TAB_META = {
  overview: { label: "概要", icon: "home" },
  history: { label: "毎月の支払い", icon: "calendar" },
  upload: { label: "アップロード", icon: "upload" },
  profile: { label: "プロフィール", icon: "user" },
};

// "2026-12" → "12"（月のタイル用の表示だけ）
const monthNumber = (monthStr) => {
  const mm = String(monthStr || "").split("-")[1];
  return mm ? String(Number(mm)) : "-";
};

export default function StudentDashboardPage() {
  const { data: session, status } = useSession();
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
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [prevYearRemaining, setPrevYearRemaining] = useState(null);

  const getStudentId = () =>
    session?.user?.studentId ||
    String(session?.user?.email || "").split("@")[0];

  // --- Fetch student record ---
  const fetchStudent = useCallback(async () => {
    if (status !== "authenticated") { setLoading(false); return; }
    const studentId = getStudentId();
    if (!studentId) { setLoading(false); return; }
    try {
      const res = await fetch(`/api/students/${studentId}`);
      if (res.ok) {
        const data = await res.json();
        setStudent(data ? { ...data, studentId } : null);
      } else {
        setStudent(null);
      }
    } catch (e) {
      setStudent(null);
    } finally {
      setLoading(false);
    }
  }, [status, session]);

  // --- Fetch payments ---
  const fetchPayments = useCallback(async () => {
    if (!session?.user) return;
    const studentId = getStudentId();
    if (!studentId) return;
    try {
      const res = await fetch(`/api/payments?studentId=${studentId}&orderBy=createdAt`);
      if (res.ok) setPayments(await res.json());
    } catch (e) { /* ignore */ }
  }, [session]);

  // --- Fetch discounts ---
  const fetchDiscounts = useCallback(async () => {
    if (!session?.user) return;
    const studentId = getStudentId();
    if (!studentId) return;
    try {
      const res = await fetch(`/api/students/${studentId}/discounts`);
      if (res.ok) setDiscounts(await res.json());
    } catch (e) { /* ignore */ }
  }, [session]);

  // Initial load and polling
  useEffect(() => {
    fetchStudent();
    fetchPayments();
    fetchDiscounts();
    const interval = setInterval(() => {
      fetchStudent();
      fetchPayments();
      fetchDiscounts();
    }, 8000);
    return () => clearInterval(interval);
  }, [fetchStudent, fetchPayments, fetchDiscounts]);

  // --- Auto-register student (first Google login) ---
  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.email) return;
    const email = session.user.email;
    const studentId = email.split("@")[0];

    const determineCourseKey = (id) => {
      const first = String(id || "").toLowerCase().charAt(0);
      switch (first) {
        case "j": return "japanese";
        case "k": return "kokusai";
        case "i": return "it";
        case "w": return "web";
        case "f": return "global";
        default:  return "unknown";
      }
    };

    const register = async () => {
      const courseKey = determineCourseKey(studentId);
      const yearCode = parseInt(String(studentId).slice(1, 3), 10);
      const today = new Date();
      const academicYear = getAcademicYear(today);
      let entranceYear = 2000 + (Number.isFinite(yearCode) ? yearCode : 0);
      if (entranceYear > academicYear) entranceYear -= 100;
      const { gradeJP, gradeEN } = getGradeInfo(entranceYear, today);

      const payload = {
        studentId,
        email,
        name: session.user?.name || "",
        courseId: courseKey,
        courseKey,
        startMonth: today.toISOString().slice(0, 7),
        entranceYear,
        grade: gradeEN,
        gradeJP,
      };

      // Try PATCH first (update existing), then POST (create new)
      const patchRes = await fetch(`/api/students/${studentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => null);

      if (!patchRes || !patchRes.ok) {
        await fetch("/api/students", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => {});
      }

      // Immediately refresh student state so courseId is available for course lookup
      const refreshRes = await fetch(`/api/students/${studentId}`).catch(() => null);
      if (refreshRes?.ok) {
        const updated = await refreshRes.json().catch(() => null);
        if (updated) setStudent({ ...updated, studentId });
      }
    };

    register();
  }, [status, session]);

  // --- Fetch course info ---
  useEffect(() => {
    if (!student?.courseId) { setCourseInfo(null); setComputedTuition(null); return; }

    const fetchCourse = async () => {
      try {
        // Compute student's year labels
        let gradeEN = student.grade || student.gradeEN || null;
        let gradeJP = student.gradeJP || null;
        if (!gradeEN && student.studentId) {
          const code = parseInt(String(student.studentId).slice(1, 3), 10);
          const today = new Date();
          const academicYear = getAcademicYear(today);
          let ey = 2000 + (Number.isFinite(code) ? code : 0);
          if (ey > academicYear) ey -= 100;
          const info = getGradeInfo(ey, today);
          gradeEN = info.gradeEN;
          gradeJP = info.gradeJP;
        }

        // Try courseKey + year (EN then JP then fallback)
        const queries = [
          gradeEN ? `/api/courses?courseKey=${encodeURIComponent(student.courseId)}&year=${encodeURIComponent(gradeEN)}` : null,
          gradeJP ? `/api/courses?courseKey=${encodeURIComponent(student.courseId)}&year=${encodeURIComponent(gradeJP)}` : null,
          `/api/courses?courseKey=${encodeURIComponent(student.courseId)}`,
        ].filter(Boolean);

        let course = null;
        for (const url of queries) {
          const res = await fetch(url);
          if (res.ok) {
            const list = await res.json();
            if (list.length > 0) { course = list[0]; break; }
          }
        }

        if (course) {
          const monthly = Number(course.pricePerMonth) || null;
          const totalFee = Number(course.fee) || Number(course.tuition) || null;
          setCourseInfo({
            id: course.id || course.code,
            name: course.name || "未設定",
            pricePerMonth: monthly,
            totalFee,
            year: course.year,
            paymentAcademicYear: course.paymentAcademicYear || null,
            monthlyTemplate: course.monthlyTemplate || null,
          });
          setComputedTuition(totalFee ?? monthly ?? 0);
        } else {
          setCourseInfo(null);
          setComputedTuition(Number(student?.totalFees) || null);
        }
      } catch (e) {
        setCourseInfo(null);
        setComputedTuition(null);
      }
    };

    fetchCourse();
  }, [student?.courseId, student?.studentId, student?.grade, student?.gradeJP, student?.totalFees]);

  // --- Previous year remaining ---
  useEffect(() => {
    if (!student?.studentId) return;
    let mounted = true;

    (async () => {
      try {
        const today = new Date();
        const academicYear = getAcademicYear(today);
        const parsedCode = parseInt(String(student.studentId || "").slice(1, 3), 10);
        let parsedEY = 2000 + (Number.isFinite(parsedCode) ? parsedCode : 0);
        if (parsedEY > academicYear) parsedEY -= 100;
        const entranceYear = student.entranceYear || parsedEY;
        const { gradeNum } = getGradeInfo(entranceYear, today);
        if (gradeNum < 2) { if (mounted) setPrevYearRemaining(0); return; }

        const prevAcademicYear = academicYear - 1;
        const res = await fetch(`/api/students/${student.studentId}/schedules`);
        if (!res.ok || !mounted) return;
        const docs = await res.json();
        const prevDocs = docs.filter((d) => typeof d.month === "string" && d.month.startsWith(`${prevAcademicYear}-`));
        const totalDue = prevDocs.reduce((s, d) => s + (Number(d.dueAmount) || 0), 0);
        const totalPaid = prevDocs.reduce((s, d) => s + (Number(d.paidAmount) || 0), 0);
        if (mounted) setPrevYearRemaining(Math.max(totalDue - totalPaid, 0));
      } catch (e) {
        if (mounted) setPrevYearRemaining(null);
      }
    })();

    return () => { mounted = false; };
  }, [student?.studentId, student?.entranceYear]);

  // Lightbox keyboard close
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") setLightboxSrc(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // --- Receipt upload ---
  const handleReceiptUpload = async (targetMonth) => {
    if (!targetMonth) return alert("対象月を選択してください。");
    if (!file || !student) return alert("ファイルを選択してください。");
    const numericAmount = Number(String(amount).replace(/[^0-9.-]/g, ""));
    if (!numericAmount || numericAmount <= 0) return alert("有効な金額を入力してください（例: 80000）");
    setUploading(true);

    try {
      const compressImage = async (inputFile, maxWidth = 1200, quality = 0.8) => {
        try {
          const bitmap = await createImageBitmap(inputFile);
          const scale = Math.min(1, maxWidth / bitmap.width);
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(bitmap.width * scale);
          canvas.height = Math.round(bitmap.height * scale);
          canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        } catch (e) { return inputFile; }
      };

      let uploadFile = file;
      try {
        const compressed = await compressImage(file, 1200, 0.8);
        if (compressed?.size < file.size) {
          uploadFile = new File([compressed], file.name.replace(/\.[^.]+$/, ".jpg"), { type: compressed.type });
        }
      } catch (e) { uploadFile = file; }

      const toBase64 = (f) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });

      const base64Data = await toBase64(uploadFile);
      const monthValue = targetMonth || student.startMonth || new Date().toISOString().slice(0, 7);

      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.studentId,
          course: student.courseId || "未設定",
          receiptBase64: base64Data,
          amount: numericAmount,
          paymentMethod: "銀行振込",
          month: monthValue,
        }),
      });

      if (!res.ok) throw new Error("upload failed");
      alert("支払い情報を保存しました！");
      setFile(null);
      setAmount("");
      setPreviewUrl(null);
      await fetchPayments();
    } catch (err) {
      console.error("アップロードエラー:", err);
      alert("アップロードに失敗しました。");
    } finally {
      setUploading(false);
    }
  };

  // --- Delete payment ---
  const handleDeletePayment = async (paymentId) => {
    if (!paymentId) return;
    if (!confirm("この支払い履歴を削除してもよろしいですか？")) return;
    try {
      const res = await fetch(`/api/payments/${paymentId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("delete failed");
      setPayments((prev) => prev.filter((p) => p.paymentId !== paymentId && p.id !== paymentId));
    } catch (err) {
      alert("削除に失敗しました。");
    }
  };

  const computeMissingMonths = () => {
    if (!student) return [];
    const startMonth = student.startMonth || new Date().toISOString().slice(0, 7);
    const [sy, sm] = startMonth.split("-").map(Number);
    let cur = new Date(sy, (sm || 1) - 1, 1);
    const now = new Date();
    const months = [];
    while (cur <= now && months.length < 24) {
      months.push(cur.toISOString().slice(0, 7));
      cur.setMonth(cur.getMonth() + 1);
    }
    const paidMonths = new Set(payments.map((p) => p.month));
    return months.filter((m) => !paidMonths.has(m)).slice(-3);
  };
  const reminders = computeMissingMonths();

  const sendReminderEmail = async () => {
    if (!student) return alert("学生情報が見つかりません。");
    if (!reminders?.length) return alert("送るべき未払いの月がありません。");
    try {
      const res = await fetch("/api/student/reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.studentId,
          email: session?.user?.email || student.email,
          name: student.name || session?.user?.name,
          reminders,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      alert("リマインダーメールを送信しました。");
    } catch (err) {
      alert("リマインダーメールの送信に失敗しました。");
    }
  };

  if (status === "unauthenticated") {
    return (
      <div className={styles.center}>
        <h2 className="ui-section-title">サインインしてください</h2>
        <button type="button" className="ui-btn" onClick={() => signIn()}>サインイン</button>
      </div>
    );
  }

  // Payment calculations
  const baseTotal = Number(courseInfo?.totalFee ?? courseInfo?.pricePerMonth ?? computedTuition ?? student?.totalFees ?? 0);
  const totalDiscount = discounts.reduce((s, d) => s + (Number(d.amount) || 0), 0);
  const total = Math.max(baseTotal - totalDiscount, 0);
  const paidFromPayments = payments.filter((p) => p.verified === true).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const paid = paidFromPayments || Number(student?.paidAmount || 0);
  const remainingBase = Math.max(total - paid, 0);
  const remaining = Math.max(remainingBase + (prevYearRemaining || 0), 0);
  const progress = total ? Math.min((paid / total) * 100, 100) : 0;

  // Display name
  const makeOrdinal = (n) => {
    if (!Number.isFinite(n)) return `${n}`;
    if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
    switch (n % 10) { case 1: return `${n}st`; case 2: return `${n}nd`; case 3: return `${n}rd`; default: return `${n}th`; }
  };
  let displayStudentYear = null;
  if (student?.studentId) {
    const code = parseInt(String(student.studentId).slice(1, 3), 10);
    if (!isNaN(code)) {
      const today = new Date();
      displayStudentYear = getAcademicYear(today) - (2000 + code) + 1;
      if (displayStudentYear < 1) displayStudentYear = 1;
    }
  }
  const studentYearJP = student?.year || student?.gradeJP || (displayStudentYear ? `${displayStudentYear}年生` : null);
  const studentYearEN = student?.grade || (displayStudentYear ? `${makeOrdinal(displayStudentYear)} Year` : null);
  const rawCourseName = courseInfo?.name || student?.courseId || session?.user?.courseName || "未設定";
  const hasJapanese = /[぀-ヿ一-龯]/.test(String(rawCourseName));
  let courseDisplayName = rawCourseName;
  if (courseInfo?.year) courseDisplayName = `${rawCourseName} ${courseInfo.year}`.trim();
  else if (hasJapanese && studentYearJP) courseDisplayName = `${rawCourseName} ${studentYearJP}`.trim();
  else if (!hasJapanese && studentYearEN) courseDisplayName = `${rawCourseName} ${studentYearEN}`.trim();

  // 表示用（render 中の簡単な組み立てだけ。計算ロジックは上のまま）
  const displayName = student?.name || session?.user?.name || "";
  const academicYearLabel = `${getAcademicYear(new Date())}年度`;
  const paymentStatusLabel = (p) => (p.verified ? "承認済み" : p.status === "却下" ? "却下" : "確認中");
  const pendingMonths = Array.from(
    new Set(payments.filter((p) => paymentStatusLabel(p) === "確認中").map((p) => p.month).filter(Boolean))
  );
  const hasPending = payments.some((p) => paymentStatusLabel(p) === "確認中");

  return (
    <div className={styles.shell}>
      <main className={styles.container}>
        {activeTab === "overview" && (
          <>
            <header className={styles.topBar}>
              <div className={styles.brand}>
                <span className={styles.logo} aria-hidden="true">P</span>
                <span className={styles.brandName}>PayEdu</span>
              </div>
              <button type="button" className={styles.bellBtn} aria-label="通知">
                <Icon name="bell" size={20} />
              </button>
            </header>

            <div className={styles.pageHead}>
              <p className={styles.eyebrow}>{academicYearLabel} · {courseDisplayName}</p>
              <h1 className={styles.pageTitle}>{displayName ? `こんにちは、${displayName}さん` : "こんにちは"}</h1>
            </div>

            <section className={`ui-card-strong ${styles.balanceCard}`} aria-label="学費の状況">
              <div>
                <p className={styles.balanceLabel}>残りの学費</p>
                <p className={styles.balanceAmount}>¥{remaining.toLocaleString()}</p>
              </div>
              <div className={styles.balanceProgress}>
                <div
                  className="ui-progress ui-progress-lg"
                  role="progressbar"
                  aria-label="支払いの進み具合"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress)}
                >
                  <span style={{ width: `${progress}%` }} />
                </div>
                <p className={styles.balanceNote}>{Math.round(progress)}% 支払い済み</p>
              </div>
              <dl className={styles.balanceGrid}>
                <div>
                  <dt>学費合計</dt>
                  <dd>¥{total.toLocaleString()}</dd>
                </div>
                <div>
                  <dt>支払い済み</dt>
                  <dd>¥{paid.toLocaleString()}</dd>
                </div>
                {typeof prevYearRemaining === "number" && prevYearRemaining > 0 && (
                  <div className={styles.balanceWide}>
                    <dt>
                      前年度（{(new Date().getMonth() + 1 >= 4 ? new Date().getFullYear() : new Date().getFullYear() - 1) - 1}年度）の残り
                    </dt>
                    <dd>¥{prevYearRemaining.toLocaleString()}</dd>
                  </div>
                )}
              </dl>
            </section>

            {hasPending && (
              <div className={styles.pendingBanner} role="status">
                <Icon name="clock" size={20} className={styles.pendingIcon} />
                <p>
                  {pendingMonths.length > 0
                    ? `${pendingMonths.map((m) => `${monthNumber(m)}月`).join("・")}分の領収書を先生が確認中です。`
                    : "領収書を先生が確認中です。"}
                </p>
              </div>
            )}

            <button type="button" className={`ui-btn ui-btn-dark ui-btn-block ${styles.bigUploadBtn}`} onClick={() => setActiveTab("upload")}>
              <Icon name="upload" size={20} />
              レシートをアップロード
            </button>

            <section className={styles.section}>
              <div className={styles.sectionHead}>
                <h2 className="ui-section-title">毎月の支払い</h2>
                <button type="button" className={`ui-btn ui-btn-text ${styles.seeAll}`} onClick={() => setActiveTab("history")}>
                  すべて見る
                </button>
              </div>
              <div className={styles.listCard}>
                {payments.length === 0 ? (
                  <p className={styles.empty}>まだ提出した領収書はありません</p>
                ) : (
                  <ul className={`ui-list ${styles.plainList}`}>
                    {payments.map((p) => {
                      const date = p.createdAt ? new Date(p.createdAt) : new Date();
                      const statusLabel = paymentStatusLabel(p);
                      return (
                        <li key={p.paymentId || p.id} className={`ui-list-row ${styles.payRow}`}>
                          <span className="ui-month-tile" aria-hidden="true">
                            {monthNumber(p.month)}
                            <small>月</small>
                          </span>
                          <div className={styles.rowBody}>
                            <p className={styles.rowAmount}>¥{p.amount?.toLocaleString()}</p>
                            <p className={styles.rowNote}>
                              {date.toLocaleDateString("ja-JP")} {date.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}に提出
                              {p.paymentMethod ? ` · ${p.paymentMethod}` : ""}
                            </p>
                            {p.rejectReason && <p className={styles.rowReject}>{p.rejectReason}</p>}
                          </div>
                          <div className={styles.rowSide}>
                            <span className="ui-chip" data-status={statusLabel}>{statusLabel}</span>
                            <div className={styles.paymentAction}>
                              {p.receiptBase64 ? (
                                <img
                                  src={p.receiptBase64}
                                  alt={`receipt-${p.paymentId}`}
                                  className={`${receiptStyles.thumb} ${styles.rowThumb}`}
                                  onClick={() => setLightboxSrc(p.receiptBase64)}
                                  role="button"
                                  tabIndex={0}
                                  aria-label="領収書を大きく表示"
                                  onKeyDown={(e) => { if (e.key === "Enter") setLightboxSrc(p.receiptBase64); }}
                                />
                              ) : (
                                <div className={`${receiptStyles.placeholder} ${styles.rowThumb}`}>
                                  <Icon name="image" size={18} className={styles.noImageIcon} title="画像なし" />
                                </div>
                              )}
                              {!p.verified && p.status !== "却下" && (
                                <button
                                  type="button"
                                  className="ui-icon-btn ui-danger"
                                  aria-label="この支払いを削除"
                                  onClick={() => handleDeletePayment(p.paymentId || p.id)}
                                >
                                  <Icon name="trash" size={18} />
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>

            {lightboxSrc && (
              <div className={receiptStyles.modal} onClick={() => setLightboxSrc(null)} role="dialog" aria-modal="true">
                <div className={receiptStyles.modalContent} onClick={(e) => e.stopPropagation()}>
                  <button type="button" className={receiptStyles.closeBtn} onClick={() => setLightboxSrc(null)} aria-label="閉じる">
                    <Icon name="close" size={20} />
                  </button>
                  <img src={lightboxSrc} alt="receipt-large" className={receiptStyles.modalImage} />
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === "history" && (
          <>
            <div className={styles.pageHead}>
              <p className={styles.eyebrow}>{courseDisplayName}</p>
              <h1 className={styles.pageTitle}>毎月の支払い</h1>
            </div>
            <PaymentSchedule student={student} courseInfo={courseInfo} payments={payments} />
          </>
        )}

        {activeTab === "upload" && (
          <>
            <div className={styles.pageHead}>
              <p className={styles.eyebrow}>先生が確認したら、支払い済みになります</p>
              <h1 className={styles.pageTitle}>レシートをアップロード</h1>
            </div>

            <section className={styles.formCard} aria-label="レシートの提出">
              <div className="ui-field">
                <label htmlFor="receipt-month" className={styles.fieldLabel}>どの月の支払いですか</label>
                <input
                  id="receipt-month"
                  type="month"
                  className={`ui-input ${styles.tallInput}`}
                  value={receiptMonth}
                  onChange={(e) => setReceiptMonth(e.target.value)}
                />
              </div>

              <label className={styles.dropZone}>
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
                  <>
                    <img src={previewUrl} alt="preview" className={styles.previewImg} />
                    <span className={styles.dropTitle}>{file?.name}</span>
                    <span className={styles.dropChange}>タップして変更</span>
                  </>
                ) : (
                  <>
                    <span className={styles.dropIcon} aria-hidden="true">
                      <Icon name="camera" size={26} />
                    </span>
                    <span className={styles.dropTitle}>写真を撮る・画像を選ぶ</span>
                    <span className={styles.dropHint}>JPG・PNG・GIF などの画像</span>
                  </>
                )}
              </label>

              <div className="ui-field">
                <label htmlFor="receipt-amount" className={styles.fieldLabel}>支払った金額</label>
                <div className="ui-input-affix">
                  <span aria-hidden="true">¥</span>
                  <input
                    id="receipt-amount"
                    type="number"
                    inputMode="numeric"
                    className={`ui-input ${styles.tallInput}`}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="例: 86000"
                    min="0"
                  />
                </div>
              </div>

              <button
                type="button"
                className={`ui-btn ui-btn-block ${styles.submitBtn}`}
                onClick={() => handleReceiptUpload(receiptMonth || undefined)}
                disabled={uploading || !file || !amount || !receiptMonth}
              >
                {uploading ? "アップロード中..." : "送信する"}
              </button>
            </section>

            {payments.length > 0 && (
              <section className={styles.section}>
                <h2 className="ui-section-title">最近の提出</h2>
                <div className={styles.listCard}>
                  <ul className={`ui-list ${styles.plainList}`}>
                    {payments.slice(0, 3).map((p) => {
                      const date = p.createdAt ? new Date(p.createdAt) : new Date();
                      const statusLabel = paymentStatusLabel(p);
                      return (
                        <li key={p.paymentId || p.id} className={`ui-list-row ${styles.recentRow}`}>
                          <span className={styles.fileTile} aria-hidden="true">
                            <Icon name="file" size={20} />
                          </span>
                          <div className={styles.rowBody}>
                            <p className={styles.recentTitle}>
                              {p.month ? `${monthNumber(p.month)}月分 · ` : ""}¥{p.amount?.toLocaleString()}
                            </p>
                            <p className={styles.rowNote}>{date.toLocaleDateString("ja-JP")}</p>
                          </div>
                          <span className="ui-chip" data-status={statusLabel}>{statusLabel}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </section>
            )}
          </>
        )}

        {activeTab === "profile" && (
          <>
            <h1 className={styles.pageTitle}>プロフィール</h1>

            <section className={`ui-card-strong ${styles.profileCard}`}>
              <div className={styles.profileAvatar} aria-hidden="true">
                {session?.user?.image
                  ? <img src={session.user.image} alt="" className={styles.profileImg} referrerPolicy="no-referrer" />
                  : <span>{(student?.name || session?.user?.name || "?").charAt(0).toUpperCase()}</span>
                }
              </div>
              <div className={styles.profileText}>
                <p className={styles.profileName}>{student?.name || session?.user?.name || "未設定"}</p>
                <p className={styles.profileEmail}>{session?.user?.email || student?.email || "-"}</p>
              </div>
            </section>

            <section className={styles.section}>
              <h2 className={styles.smallHeading}>学籍情報</h2>
              <dl className={styles.infoList}>
                {[
                  { label: "学籍番号", value: student?.studentId || "未登録" },
                  { label: "コース", value: courseDisplayName || "未設定" },
                  { label: "学年", value: student?.gradeJP || studentYearJP || "-" },
                  { label: "入学年", value: student?.entranceYear ? `${student.entranceYear}年` : "-" },
                ].map(({ label, value }) => (
                  <div key={label} className={styles.infoRow}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className={styles.section}>
              <h2 className={styles.smallHeading}>テーマカラー</h2>
              <div className="ui-card">
                <ThemePicker layout="inline" skip="sidebar" title={null} />
              </div>
            </section>

            <Logout variant="block" />
          </>
        )}
      </main>

      <nav className={styles.tabBar} role="tablist" aria-label="メインメニュー">
        {["overview", "history", "upload", "profile"].map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            className={`${styles.tab} ${activeTab === tab ? styles.active : ""}`}
            onClick={() => setActiveTab(tab)}
          >
            <Icon name={TAB_META[tab].icon} size={22} />
            <span>{TAB_META[tab].label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
