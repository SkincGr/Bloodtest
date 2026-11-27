import { NextRequest, NextResponse } from "next/server";
import { COOKIE, verifySession } from "@/lib/auth";

// Phones (not tablets): Android with "Mobile", iPhone, iPod, Windows Phone, ...
const PHONE = /Android.+Mobile|iPhone|iPod|Windows Phone|IEMobile|BlackBerry|Opera Mini|Mobile.+Firefox/i;

export async function middleware(req: NextRequest) {
  if (await verifySession(req.cookies.get(COOKIE)?.value)) {
    // A phone gets one page only (/m), unless it chose "Πλήρης εμφάνιση" (cookie `full`, until the browser is closed);
    // on any other device /m doesn't exist.
    const { pathname } = req.nextUrl;
    const phone = PHONE.test(req.headers.get("user-agent") ?? "");
    const full = req.cookies.get("full")?.value === "1";
    if (phone && !full && pathname !== "/m" && !pathname.startsWith("/api/")) return NextResponse.redirect(new URL("/m", req.url));
    if (!phone && pathname === "/m") return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }
  if (req.nextUrl.pathname.startsWith("/api/"))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!login|api/login|_next|favicon.ico).*)"] };
