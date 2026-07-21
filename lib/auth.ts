import { cookies } from "next/headers";

const COOKIE_NAME = "viz360_session";

export async function getSession() {
  const store = await cookies();
  const userId = store.get(COOKIE_NAME)?.value;
  return userId === "usr_sumit" ? { userId, name: "Sumit", workspaceId: "ws_viz" } : null;
}

export function sessionCookie() {
  return {
    name: COOKIE_NAME,
    value: "usr_sumit",
    options: { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 30 },
  };
}

export function clearSessionCookie() {
  return { name: COOKIE_NAME, value: "", options: { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 0 } };
}
