// 権限の一覧（画面とサーバーの両方から使う。"use client" は付けない）
// 権限マスタ（②）では、ロールごとにこの中から権限を選ぶ。

export const PERMISSIONS = [
  { key: "payments.approve", label: "支払いの承認", description: "承認・却下・取り消し" },
  { key: "payments.view", label: "支払いの閲覧", description: "全員の支払い・集計・Excel 出力" },
  { key: "courses.manage", label: "コース管理", description: "コースの追加・編集・削除" },
  { key: "students.manage", label: "学生管理", description: "割引・年度移行・学生の削除・学生一覧" },
  { key: "users.manage", label: "ユーザー管理", description: "ユーザー管理と権限マスタ" },
  { key: "logs.view", label: "操作ログ", description: "操作ログの閲覧" },
];

export const ALL_PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

export function defaultPermissionsFor({ role, isAdmin }) {
  // 権限マスタが読めないときの決め方（マイグレーションの初期値と同じ）
  // 管理者: すべて / 教員: ユーザー管理以外のすべて / 学生: なし
  if (isAdmin) return ALL_PERMISSION_KEYS.slice();
  if (role === "teacher") return ALL_PERMISSION_KEYS.filter((k) => k !== "users.manage");
  return [];
}

export function hasPermission(user, key) {
  return Array.isArray(user?.permissions) && user.permissions.includes(key);
}
