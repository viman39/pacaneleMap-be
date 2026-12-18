import { Router } from "express";
import * as controller from "./auth.controller.ts";
import { requireAuth } from "../../middleware/require-auth.middleware.ts";
import { requireAuthOrigin } from "../../middleware/auth-origin.middleware.ts";
export const authRouter = Router();
authRouter.post("/login", requireAuthOrigin, controller.loginUser);
authRouter.post("/new-password", requireAuthOrigin, controller.newPassword);
authRouter.post("/refresh", requireAuthOrigin, controller.refresh);
authRouter.post("/logout", requireAuthOrigin, controller.logout);
authRouter.post(
  "/forgot-password",
  requireAuthOrigin,
  controller.forgotPassword
);
authRouter.post("/reset-password", requireAuthOrigin, controller.resetPassword);
authRouter.get("/me", requireAuth, controller.getCurrentUser);
