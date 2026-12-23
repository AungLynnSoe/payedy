import Link from "next/link";

export default function AuthErrorPage({ searchParams }) {
  const error = searchParams?.error || "";

  let title = "サインインエラー";
  let message = "サインインに失敗しました。もう一度お試しください。";

  // Map common NextAuth error codes to friendly Japanese messages
  switch (error) {
    case "AccessDenied":
      // Our signIn callback returns false for non-institution emails
      title = "サインイン拒否";
      message =
        "所属メールでのみサインイン可能です。osfl.ac.jp または std.it-college.ac.jp のメールアドレスでお試しください。";
      break;
    case "CredentialsSignin":
      title = "資格情報エラー";
      message = "学生番号またはパスワードが正しくありません。";
      break;
    case "Configuration":
      title = "設定エラー";
      message = "認証の設定に問題があります。管理者に連絡してください。";
      break;
    case "OAuthAccountNotLinked":
      title = "アカウントのリンクが必要です";
      message =
        "このプロバイダでサインインするには、既存アカウントとリンクする必要があります。別の方法でサインインしてください。";
      break;
    default:
      if (error) {
        message = `エラーコード: ${error}`;
      }
  }

  return (
    <div style={{ maxWidth: 560, margin: "64px auto", padding: "0 16px" }}>
      <section className="ui-card" role="alert" style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <span
          aria-hidden="true"
          style={{ width: 52, height: 52, borderRadius: "50%", background: "var(--error-light)", color: "var(--error)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" focusable="false">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5M12 16h.01" />
          </svg>
        </span>
        <h1 style={{ fontSize: 24, margin: 0 }}>{title}</h1>
        <p className="ui-sub" style={{ margin: 0 }}>{message}</p>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center", marginTop: 8 }}>
          <Link href="/" className="ui-btn">
            ログインに戻る
          </Link>
          <Link href="/" className="ui-btn ui-btn-secondary">
            ホームへ
          </Link>
        </div>

        <p className="ui-muted" style={{ marginTop: 12, marginBottom: 0, fontSize: 13 }}>
          ご不明な点があれば管理者にお問い合わせください。
        </p>
      </section>
    </div>
  );
}
