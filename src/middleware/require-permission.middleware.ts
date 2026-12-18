import type { Request, Response, NextFunction } from "express";
import {
  UnauthenticatedError,
} from "../modules/auth/auth.error.ts";

export function requirePermission() {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      next(new UnauthenticatedError());
      return;
    }


    next();
  };
}
