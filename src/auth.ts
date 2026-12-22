/**
 * Auth.js (Credentials) ของหลังบ้าน: เซสชันแบบ JWT เก็บแค่ id ผู้ใช้
 * บทบาทและร้านที่ใช้งานอ่านจาก Membership ในฐานข้อมูลทุกคำขอ (src/server/admin/session.ts)
 * จึงถอดสิทธิ์แล้วมีผลทันที และไม่เชื่อ tenantId/role ที่อยู่ใน token หรือมาจาก client
 */
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { authenticateStaff } from "@/server/admin";
import { getPrisma } from "@/server/db";

const SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const email = typeof credentials["email"] === "string" ? credentials["email"] : "";
        const password = typeof credentials["password"] === "string" ? credentials["password"] : "";
        const user = await authenticateStaff(getPrisma(), email, password);
        return user ? { id: user.id, email: user.email, name: user.name } : null;
      },
    }),
  ],
  session: { strategy: "jwt", maxAge: SESSION_MAX_AGE_SECONDS },
  pages: { signIn: "/admin/login" },
  trustHost: true,
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
