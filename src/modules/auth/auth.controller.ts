import type { Request, Response } from "express";
import {
  loginSchema,
  newPasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "./auth.validation.ts";
import { getValidationError } from "../../utils/error.utils.ts";
import * as service from "./auth.service.ts";
import { UnauthenticatedError } from "./auth.error.ts";
import { AuthOperationError } from "./auth-operation.error.ts";
import { clearSession, readSession, writeSession } from "./auth.cookie.ts";

function completeLogin(
  res: Response,
  result: Awaited<ReturnType<typeof service.newPassword>>
) {
  if (!result.refreshToken)
    throw new AuthOperationError(
      502,
      "AUTH_PROVIDER_ERROR",
      "Authentication service returned an incomplete session."
    );
  writeSession(res, result.refreshToken);
  const { refreshToken: _token, ...response } = result;
  res.setHeader("Cache-Control", "no-store");
  res.json(response);
}
export async function loginUser(req: Request, res: Response) {
  const input = loginSchema.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: getValidationError(input.error) });
    return;
  }
  const result = await service.loginUser(input.data.email, input.data.password);
  res.setHeader("Cache-Control", "no-store");
  if (result.nextStep === "NEW_PASSWORD_REQUIRED") {
    res.json(result);
    return;
  }
  completeLogin(res, result);
}
export async function newPassword(req: Request, res: Response) {
  const input = newPasswordSchema.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: getValidationError(input.error) });
    return;
  }
  completeLogin(
    res,
    await service.newPassword(
      input.data.username,
      input.data.password,
      input.data.session
    )
  );
}
export async function refresh(req: Request, res: Response) {
  const session = readSession(req);
  if (!session) {
    clearSession(res);
    throw new UnauthenticatedError();
  }
  try {
    const result = await service.refresh(session.token);
    if (result.refreshToken)
      writeSession(res, result.refreshToken, session.expiresAt);
    const { refreshToken: _token, ...response } = result;
    res.setHeader("Cache-Control", "no-store");
    res.json(response);
  } catch (error) {
    if (error instanceof UnauthenticatedError) clearSession(res);
    throw error;
  }
}
export async function logout(req: Request, res: Response) {
  const session = readSession(req);
  clearSession(res);
  if (session) await service.logout(session.token);
  res.status(204).end();
}
export async function forgotPassword(req: Request, res: Response) {
  const input = forgotPasswordSchema.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: getValidationError(input.error) });
    return;
  }
  await service.forgotPassword(input.data.email);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    message: "If the account is eligible, a recovery code will be sent.",
    nextStep: "RESET_PASSWORD",
  });
}
export async function resetPassword(req: Request, res: Response) {
  const input = resetPasswordSchema.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ error: getValidationError(input.error) });
    return;
  }
  await service.resetPassword(
    input.data.email,
    input.data.code,
    input.data.password
  );
  clearSession(res);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    message: "Password reset successfully. Sign in with your new password.",
    nextStep: "LOGIN",
  });
}
export function getCurrentUser(req: Request, res: Response) {
  if (!req.auth) throw new UnauthenticatedError();
  res.setHeader("Cache-Control", "no-store");
  res.json({ user: { id: req.auth.userId } });
}
