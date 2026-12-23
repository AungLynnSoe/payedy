"use client";

import React from "react";
import Icon from "./Icon";
import {
  SCHOOL_MONTHS,
  computePlan,
  formatMoneyInput,
  sortMonths,
  yen,
} from "@/lib/courseTemplate";
import styles from "./CoursePaymentFields.module.css";

const key = (m) => String(m).padStart(2, "0");

/**
 * 学費・月額・支払いのある月の入力欄（コース追加のモーダルとコース編集で共通。CourseAdd.dc.html）
 * 値は親が持つ: { fee, permonth, months, overrides }。変わったら onChange(一部の値) を呼ぶ。
 */
export default function CoursePaymentFields({
  idPrefix = "course",
  fee,
  permonth,
  months,
  overrides = {},
  onChange,
  feeError = false,
}) {
  const plan = computePlan({ fee, permonth, months, overrides });

  const toggleMonth = (m) => {
    const on = months.includes(m);
    const next = on ? months.filter((x) => x !== m) : sortMonths([...months, m]);
    // 外した月の個別の金額は消しておく
    const patch = { months: next };
    if (on && overrides[key(m)]) {
      const rest = { ...overrides };
      delete rest[key(m)];
      patch.overrides = rest;
    }
    onChange(patch);
  };

  const autoMonthly = () => {
    if (plan.feeN > 0 && plan.monthCount > 0) {
      // 切り捨てにして、余りは最後の月に足す（computePlan の remainder）
      onChange({ permonth: yen(Math.floor(plan.feeN / plan.monthCount)), overrides: {} });
    }
  };

  const overrideCount = plan.months.filter((m) => overrides[key(m)]).length;

  return (
    <>
      {/* 学費と月額 */}
      <div className={styles.twoCol}>
        <div className="ui-field">
          <label className="ui-label" htmlFor={`${idPrefix}-fee`}>
            学費（1年あたり）<span className="ui-required" aria-hidden="true">*</span>
          </label>
          <div className="ui-input-affix">
            <span aria-hidden="true">¥</span>
            <input
              id={`${idPrefix}-fee`}
              className="ui-input ui-num"
              type="text"
              inputMode="numeric"
              placeholder="1,200,000"
              value={fee}
              aria-invalid={feeError ? "true" : "false"}
              aria-describedby={feeError ? `${idPrefix}-fee-error` : undefined}
              onChange={(e) => onChange({ fee: formatMoneyInput(e.target.value) })}
            />
          </div>
          {feeError && (
            <p id={`${idPrefix}-fee-error`} className="ui-field-error" role="alert">学費を入力してください</p>
          )}
        </div>
        <div className="ui-field">
          <label className="ui-label" htmlFor={`${idPrefix}-permonth`}>月額</label>
          <div className="ui-input-affix">
            <span aria-hidden="true">¥</span>
            <input
              id={`${idPrefix}-permonth`}
              className="ui-input ui-num"
              type="text"
              inputMode="numeric"
              placeholder="100,000"
              value={permonth}
              onChange={(e) => onChange({ permonth: formatMoneyInput(e.target.value) })}
            />
          </div>
        </div>
      </div>

      <div className={styles.auto}>
        <p>学費 ÷ 支払いのある月（{plan.monthCount}か月）で月額を計算できます</p>
        <button
          type="button"
          className={styles.linkBtn}
          onClick={autoMonthly}
          disabled={!(plan.feeN > 0 && plan.monthCount > 0)}
        >
          月額を自動で入れる
        </button>
      </div>

      {/* 支払いのある月 */}
      <fieldset className={styles.fieldset}>
        <legend className="ui-label">支払いのある月</legend>
        <div className={styles.monthsHead}>
          <p className="ui-hint">押した月に支払いがあります。最後の月が完納の期限になります。</p>
          <div>
            <button type="button" className={styles.linkBtn} onClick={() => onChange({ months: SCHOOL_MONTHS.slice() })}>
              全部選ぶ
            </button>
            <button type="button" className={styles.linkBtn} onClick={() => onChange({ months: [], overrides: {} })}>
              全部外す
            </button>
          </div>
        </div>
        <div className={styles.monthsGrid}>
          {SCHOOL_MONTHS.map((m) => (
            <button
              key={m}
              type="button"
              className={styles.monthBtn}
              aria-pressed={months.includes(m)}
              onClick={() => toggleMonth(m)}
            >
              {m}月
            </button>
          ))}
        </div>
        <div className={styles.total}>
          <span>
            {plan.monthCount}か月の合計 <strong>{plan.yearTotal > 0 ? `¥${yen(plan.yearTotal)}` : "—"}</strong>
          </span>
          {plan.mismatch && (
            <span className={styles.mismatch}>
              <Icon name="alert" size={14} strokeWidth={2} />
              {plan.totalDiff > 0
                ? `学費より ¥${yen(plan.totalDiff)} 少ないです`
                : `学費より ¥${yen(-plan.totalDiff)} 多いです`}
            </span>
          )}
        </div>

        {/* 月ごとに金額を変える（入学月だけ高い、など） */}
        {plan.monthCount > 0 && (
          <details className={styles.details} open={overrideCount > 0 || undefined}>
            <summary>
              月ごとに金額を変える
              {overrideCount > 0 && <span className="ui-chip ui-chip-primary">{overrideCount}か月を変更中</span>}
            </summary>
            <p className="ui-hint">空欄の月は月額（端数は最後の月）になります。</p>
            <div className={styles.overrideGrid}>
              {plan.months.map((m) => (
                <label key={m} className={styles.overrideCell}>
                  <span>{m}月</span>
                  <input
                    className="ui-input ui-num"
                    type="text"
                    inputMode="numeric"
                    placeholder={yen(plan.amounts[m] || 0)}
                    value={overrides[key(m)] || ""}
                    onChange={(e) =>
                      onChange({ overrides: { ...overrides, [key(m)]: formatMoneyInput(e.target.value) } })
                    }
                  />
                </label>
              ))}
            </div>
            {overrideCount > 0 && (
              <button type="button" className={styles.linkBtn} onClick={() => onChange({ overrides: {} })}>
                すべて月額に戻す
              </button>
            )}
          </details>
        )}
      </fieldset>

      {/* まとめ */}
      <div className={styles.note} role="note" aria-live="polite">
        <Icon name="calendar" size={18} strokeWidth={2} />
        <p>{plan.summary}</p>
      </div>
    </>
  );
}

/** 学年の切り替え（1年生 / 2年生 / 3年生）。値は今までと同じ "1st Year" など。 */
export function GradeToggle({ value, onChange, legend = "学年" }) {
  return (
    <fieldset className={styles.fieldset}>
      <legend className="ui-label">{legend}</legend>
      <div className={styles.toggleGrid}>
        {[["1st Year", "1年生"], ["2nd Year", "2年生"], ["3rd Year", "3年生"]].map(([v, label]) => (
          <button
            key={v}
            type="button"
            className={styles.toggle}
            aria-pressed={value === v}
            onClick={() => onChange(v)}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
