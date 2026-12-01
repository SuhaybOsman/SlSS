import { NextResponse, type NextRequest } from "next/server";
import { sameOrigin } from "@/server/http/request";

/** POST /api/lang (form: lang=so|en, back=/path) — sets the language cookie and returns to a same-site path. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req.headers)) return new NextResponse("Forbidden", { status: 403 });
  const form = await req.formData();
  const lang = form.get("lang") === "en" ? "en" : "so";
  const backRaw = String(form.get("back") ?? "/");
  // Only allow local absolute paths (blocks open redirects such as //evil.example or /\evil).
  const back = /^\/(?![\/\\])[\w\-\/.?=&%]*$/.test(backRaw) ? backRaw : "/";
  const res = NextResponse.redirect(new URL(back, req.nextUrl.origin), 303);
  res.cookies.set("lang", lang, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: 31536000,
  });
  return res;
}
