import { NextResponse } from "next/server";
import { clearSessionCookie, getSession, sessionCookie } from "@/lib/auth";

export async function GET() {
  return NextResponse.json({ session: await getSession() });
}

export async function POST() {
  const response = NextResponse.json({ session: { userId: "usr_sumit", name: "Sumit", workspaceId: "ws_viz" } });
  const cookie = sessionCookie();
  response.cookies.set(cookie.name, cookie.value, cookie.options);
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  const cookie = clearSessionCookie();
  response.cookies.set(cookie.name, cookie.value, cookie.options);
  return response;
}
