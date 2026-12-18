import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { config } from "../../config/env.ts";
import { authConfig } from "../../config/auth.ts";

const cookieName = "admin_refresh";
const options = {
  httpOnly: true,
  secure: authConfig.secureCookies,
  sameSite: "lax" as const,
  path: "/auth",
};
const sign = (value: string) =>
  createHmac("sha256", config.cognito.clientSecret)
    .update("admin-session:" + value)
    .digest("base64url");

export function readSession(
  req: Request
): { token: string; expiresAt: number } | undefined {
  const raw = req.headers.cookie
    ?.split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
  if (!raw) return;
  try {
    const [payload, signature] = decodeURIComponent(raw).split(".");
    if (!payload || !signature) return;
    const expected = Buffer.from(sign(payload));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
      return;
    const session = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (
      typeof session.token !== "string" ||
      !Number.isFinite(session.expiresAt) ||
      session.expiresAt <= Date.now()
    )
      return;
    return session;
  } catch {
    return;
  }
}

export function writeSession(
  res: Response,
  token: string,
  expiresAt = Date.now() + authConfig.sessionSeconds * 1000
) {
  const payload = Buffer.from(JSON.stringify({ token, expiresAt })).toString(
    "base64url"
  );
  res.cookie(cookieName, `${payload}.${sign(payload)}`, {
    ...options,
    expires: new Date(expiresAt),
  });
}

export function clearSession(res: Response) {
  res.clearCookie(cookieName, options);
}
