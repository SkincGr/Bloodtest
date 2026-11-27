import { NextResponse } from "next/server";
import { COOKIE } from "@/lib/auth";

// POST: ends the session (the cookie is cleared).
export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
