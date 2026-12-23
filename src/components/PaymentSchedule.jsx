"use client";

import React, { useMemo } from "react";
import ReceiptList from "./ReceiptList";
import styles from "./PaymentSchedule.module.css";
import {
  getScheduleMonths,
  getMonthlyDue,
  allocatePayments,
  getMonthStatus,
} from "@/lib/paymentAllocation";

export default function PaymentSchedule({ student, courseInfo, payments = [] }) {
  const determineScheduleYear = () => {
    const val = courseInfo?.paymentAcademicYear ?? null;
    if (val != null) return Number(val);
    const now = new Date();
    return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  };

  const year = determineScheduleYear();
  const scheduleMonths = getScheduleMonths(courseInfo, year);
  const monthlyDueFn = (monthId) => getMonthlyDue(monthId, courseInfo);

  const monthData = useMemo(() => {
    const verifiedPayments = (payments || []).filter((p) => p.verified === true);
    const allocated = allocatePayments(verifiedPayments, scheduleMonths, monthlyDueFn);

    return scheduleMonths.map((monthId) => {
      const due = monthlyDueFn(monthId);
      const alloc = allocated[monthId] || { paid: 0, payments: [] };
      const status = getMonthStatus(alloc.paid, due);
      const [y, m] = monthId.split("-");
      const dueDate = new Date(Number(y), Number(m), 0).toLocaleDateString("ja-JP");
      return { month: monthId, due, paid: alloc.paid, status, payments: alloc.payments, dueDate };
    });
  }, [payments, scheduleMonths.join(","), courseInfo?.pricePerMonth, courseInfo?.totalFee, JSON.stringify(courseInfo?.monthlyTemplate)]);

  const paidCount = monthData.filter((m) => m.status === "支払い済み").length;

  // 表示用: 先生の確認待ち（未承認・未却下）の領収書がある月の数
  const pendingMonthCount = new Set(
    (payments || [])
      .filter((p) => !p.verified && p.status !== "却下" && scheduleMonths.includes(p.month))
      .map((p) => p.month)
  ).size;

  const toJaMonth = (monthStr) => {
    const [y, m] = monthStr.split("-");
    return `${y}年 ${Number(m)}月`;
  };

  return (
    <section className={styles.schedule}>
      <div className={styles.scheduleHeader}>
        <p className={styles.yearLabel}>{year ?? "-"}年度 支払いスケジュール</p>
        <p className={styles.scheduleProgress}>
          {paidCount} / {monthData.length} ヶ月完了
        </p>
      </div>

      <div className={styles.summary}>
        <div className={styles.summaryCard}>
          <p className={styles.summaryLabel}>支払い済み</p>
          <p className={`${styles.summaryValue} ${styles.summaryPaid}`}>{paidCount}か月</p>
        </div>
        <div className={styles.summaryCard}>
          <p className={styles.summaryLabel}>確認中</p>
          <p className={`${styles.summaryValue} ${styles.summaryPending}`}>{pendingMonthCount}か月</p>
        </div>
        <div className={styles.summaryCard}>
          <p className={styles.summaryLabel}>残り</p>
          <p className={styles.summaryValue}>{monthData.length - paidCount}か月</p>
        </div>
      </div>

      <div className={styles.listCard}>
        {monthData.length === 0 ? (
          <p className={styles.empty}>支払いの予定がありません</p>
        ) : (
          <ul className={styles.list}>
            {monthData.map((s) => (
              <li key={s.month} className={styles.row}>
                <span className={styles.monthTile} aria-hidden="true">
                  {Number(s.month.split("-")[1])}
                </span>
                <div className={styles.rowBody}>
                  <p className={styles.amountText}>¥{s.due.toLocaleString()}</p>
                  <p className={styles.rowNote}>
                    {toJaMonth(s.month)} · 期限 {s.dueDate}
                  </p>
                  {s.status === "一部支払い" && s.paid > 0 && (
                    <p className={styles.partialNote}>¥{s.paid.toLocaleString()} 済み</p>
                  )}
                  {s.payments.length > 0 && (
                    <div className={styles.receipts}>
                      <ReceiptList payments={s.payments} />
                    </div>
                  )}
                </div>
                <span
                  className={`ui-chip ${styles.statusText} ${
                    s.status === "支払い済み"
                      ? styles.paid
                      : s.status === "一部支払い"
                      ? styles.partial
                      : styles.unpaid
                  }`}
                  data-status={s.status}
                >
                  {s.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
