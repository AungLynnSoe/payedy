// コースの「支払いのある月」と金額の計算（コース追加・コース編集で共通）
//
// 保存する形（Course.monthlyTemplate）は今までと同じ:
//   { "01": 80000, "04": 80000, ... }  キーは月（2桁）、値はその月の金額。入っていない月は支払いなし。
// 支払い予定（lib/paymentAllocation.js）は 1月〜12月の暦の年で作られるので、月は 1月始まりで並べる。

export const SCHOOL_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const key = (m) => String(m).padStart(2, "0");

// "1,200,000" → 1200000（数字以外は無視。空なら 0）
export function toNumber(s) {
  const n = parseInt(String(s ?? "").replace(/[^0-9]/g, ""), 10);
  return Number.isNaN(n) ? 0 : n;
}

export const yen = (n) => Number(n).toLocaleString("ja-JP");

// 入力中の金額をカンマ区切りにする（空なら空のまま）
export function formatMoneyInput(s) {
  const n = toNumber(s);
  return n > 0 ? yen(n) : "";
}

// 月を 1月→12月の順に並べ直す
export function sortMonths(months) {
  return SCHOOL_MONTHS.filter((m) => months.includes(m));
}

/**
 * 入力から、各月の金額・合計・まとめの文を計算する。
 * @param {object} p
 * @param {string|number} p.fee        学費（1年あたり）
 * @param {string|number} p.permonth   月額
 * @param {number[]}      p.months     支払いのある月（1〜12）
 * @param {object}        p.overrides  月ごとに変えた金額 { "04": "100,000" }（空・未設定なら月額のまま）
 */
export function computePlan({ fee, permonth, months = [], overrides = {} }) {
  const feeN = toNumber(fee);
  const monthlyN = toNumber(permonth);
  const ms = sortMonths(months);
  const monthCount = ms.length;
  const firstMonth = ms[0];
  const lastMonth = ms[monthCount - 1];

  // 割り切れない端数（月の数より小さい差）は、最後の月（完納の月）に足して合計を学費に合わせる
  // 例: 860,000 ÷ 7 → 122,857 × 6か月 + 最後の月 122,858 = 860,000
  const hasOverrides = ms.some((m) => toNumber(overrides[key(m)]) > 0);
  const diff = feeN - monthlyN * monthCount;
  const remainder =
    !hasOverrides && feeN > 0 && monthlyN > 0 && monthCount > 0 && diff !== 0 && Math.abs(diff) < monthCount
      ? diff
      : 0;

  // 各月の金額（月額 → 端数 → 個別に変えた金額の順に決める）
  const amounts = {};
  for (const m of ms) {
    let amount = monthlyN;
    if (m === lastMonth) amount += remainder;
    const o = toNumber(overrides[key(m)]);
    if (o > 0) amount = o;
    amounts[m] = amount;
  }

  const yearTotal = ms.reduce((sum, m) => sum + amounts[m], 0);
  const totalDiff = feeN - yearTotal; // プラス = 学費より少ない
  const mismatch = feeN > 0 && yearTotal > 0 && totalDiff !== 0;

  // 保存する形
  const template = {};
  for (const m of ms) if (amounts[m] > 0) template[key(m)] = amounts[m];

  // まとめの文
  const distinct = [...new Set(ms.map((m) => amounts[m]))];
  let perPayment = "";
  if (monthCount > 0 && yearTotal > 0) {
    if (distinct.length === 1) {
      perPayment = `毎回 ¥${yen(distinct[0])} です。`;
    } else if (!hasOverrides && remainder !== 0) {
      perPayment = `毎回 ¥${yen(monthlyN)}、最後の${lastMonth}月だけ ¥${yen(amounts[lastMonth])} です。`;
    } else {
      perPayment = "月によって金額が違います。";
    }
  }
  const summary =
    monthCount === 0
      ? "支払いのある月を選んでください。"
      : `${firstMonth}月〜${lastMonth}月の${monthCount}回払いで、${lastMonth}月までに` +
        (feeN > 0 ? `学費 ¥${yen(feeN)} を` : "学費を") +
        "全部払います。" +
        perPayment;

  return {
    feeN, monthlyN, months: ms, monthCount, firstMonth, lastMonth,
    remainder, amounts, yearTotal, totalDiff, mismatch, template, summary, hasOverrides,
  };
}

/**
 * 保存されている monthlyTemplate を、フォームの値（months / permonth / overrides）に戻す。
 * 月額と違う金額の月だけを overrides に入れる。最後の月の端数（月の数より小さい差）は
 * 自動で計算し直せるので overrides に入れない。
 */
export function templateToForm(template, pricePerMonth, fee) {
  const entries = Object.entries(template || {})
    .filter(([k, v]) => /^\d{2}$/.test(k) && toNumber(v) > 0)
    .map(([k, v]) => [Number(k), toNumber(v)]);

  if (entries.length === 0) {
    return { months: SCHOOL_MONTHS.slice(), permonth: pricePerMonth ? yen(pricePerMonth) : "", overrides: {} };
  }

  const months = sortMonths(entries.map(([m]) => m));
  // 月額: 保存されている pricePerMonth、無ければ一番多い金額
  let base = toNumber(pricePerMonth);
  if (!base) {
    const count = {};
    for (const [, v] of entries) count[v] = (count[v] || 0) + 1;
    base = Number(Object.entries(count).sort((a, b) => b[1] - a[1])[0][0]);
  }

  const lastMonth = months[months.length - 1];
  const feeN = toNumber(fee);
  const expectedRemainder = feeN - base * months.length;
  const overrides = {};
  for (const [m, v] of entries) {
    if (v === base) continue;
    const isRemainder =
      m === lastMonth && Math.abs(expectedRemainder) < months.length && v === base + expectedRemainder;
    if (!isRemainder) overrides[key(m)] = yen(v);
  }

  return { months, permonth: base ? yen(base) : "", overrides };
}
