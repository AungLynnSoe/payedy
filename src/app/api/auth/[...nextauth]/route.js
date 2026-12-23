import NextAuth from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import {
  createOrGetUserByEmail,
  validateUserCredentials,
  isAllowedInstitutionEmail,
  determineRoleByEmail,
} from "@/data/users";
import { resolveAccess } from "@/lib/roles";
import { logAudit } from "@/lib/audit";

// デモ用の ID・パスワードのログイン（w24002 / admin、パスワードは "password"）。
// 誰でも教員としてログインできてしまうので、開発中（yarn dev）だけ有効にする。本番（Vercel）では使えない。
const ENABLE_DEMO_LOGIN = process.env.NODE_ENV !== "production";

export const authOptions = {
  providers: [
    ...(ENABLE_DEMO_LOGIN ? [CredentialsProvider({
      name: "Credentials",
      credentials: {
        studentId: { label: "Student ID", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const user = validateUserCredentials(
          credentials.studentId,
          credentials.password
        );
        if (user) return user;
        return null;
      },
    })] : []),

    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      authorization: {
        params: {
          prompt: "consent",
          access_type: "offline",
          response_type: "code",
        },
      },
      async profile(googleProfile) {
        const email = googleProfile.email || "";
        const user = isAllowedInstitutionEmail(email)
          ? createOrGetUserByEmail(email, googleProfile.name)
          : null;
        return {
          id: googleProfile.sub || googleProfile.id || email,
          name: googleProfile.name || "",
          email,
          image: googleProfile.picture || null,
          role: user?.role || "student",
        };
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        // メールの形から決めたロール（権限マスタで割り当てが無いときに使う）
        token.emailRole = user.role || "student";
        const email = user.email || token.email || "";
        token.studentId = String(email).split("@")[0].toLowerCase();
        token.accessCheckedAt = 0;
      }
      // ロールと権限は権限マスタ（src/lib/roles.js）から決める。
      // 権限マスタを変えたら1分以内に反映されるよう、1分ごとに読み直す。
      const STALE_MS = 60 * 1000;
      if (!token.accessCheckedAt || Date.now() - token.accessCheckedAt > STALE_MS) {
        // 前からログインしている人は emailRole が無いので、それまでの role を使う
        if (!token.emailRole) token.emailRole = token.role || determineRoleByEmail(token.email);
        const emailRole = token.emailRole;
        const access = await resolveAccess(token.email, emailRole);
        token.role = access.role;
        token.roleKey = access.roleKey;
        token.roleName = access.roleName;
        token.permissions = access.permissions;
        token.isAdmin = access.isAdmin;
        token.accessCheckedAt = Date.now();
      }
      return token;
    },

    async session({ session, token }) {
      if (token?.role) session.user.role = token.role;
      session.user.isAdmin = Boolean(token?.isAdmin);
      session.user.roleKey = token?.roleKey || token?.role || "student";
      session.user.roleName = token?.roleName || "";
      session.user.permissions = Array.isArray(token?.permissions) ? token.permissions : [];
      if (token?.studentId) session.user.studentId = token.studentId;
      if (!session.user.studentId && session.user.email) {
        session.user.studentId = String(session.user.email).split("@")[0].toLowerCase();
      }
      return session;
    },

    async signIn({ user, account }) {
      if (account?.provider === "google") {
        const email = user?.email;
        if (!email) return true;
        // Reject non-institution emails
        if (!isAllowedInstitutionEmail(email)) return false;
      }
      return true;
    },

    async redirect({ url, baseUrl }) {
      if (url && url.startsWith("/")) return `${baseUrl}${url}`;
      try {
        const target = new URL(url);
        if (target.origin === baseUrl) return url;
      } catch (_) {}
      return `${baseUrl}/auth/redirect`;
    },
  },

  pages: {
    signIn: "/",
    error: "/auth/error",
  },

  events: {
    // Record only admin/teacher logins — student logins are out of scope.
    async signIn({ user }) {
      if (user?.role !== "teacher") return;
      await logAudit({
        actor: user.email || user.studentId || user.id,
        actorName: user.name,
        action: "LOGIN",
      });
    },
  },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
