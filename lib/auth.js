import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const key = () => new TextEncoder().encode(process.env.AUTH_SECRET || "dev-only-secret-change-me");

export async function setSession(id) {
  const t = await new SignJWT({ id }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("60d").sign(key());
  (await cookies()).set("ft", t, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 86400 });
}
export async function clearSession() {
  (await cookies()).delete("ft");
}
export async function sessionId() {
  try {
    const t = (await cookies()).get("ft")?.value;
    return t ? (await jwtVerify(t, key())).payload.id : null;
  } catch {
    return null;
  }
}
