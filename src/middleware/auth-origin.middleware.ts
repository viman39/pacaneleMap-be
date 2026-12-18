import type { RequestHandler } from "express";
import { authConfig } from "../config/auth.ts";

export const requireAuthOrigin: RequestHandler = (req, res, next) => {
  if (req.get("Origin") !== authConfig.frontendOrigin) {
    res
      .status(403)
      .json({
        error: {
          code: "INVALID_ORIGIN",
          message: "Request origin is not allowed",
        },
      });
    return;
  }
  next();
};
