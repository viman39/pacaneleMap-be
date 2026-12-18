import * as z from "zod";
export const loginSchema = z.object({ email: z.email(), password: z.string().min(1) });
export const newPasswordSchema = z.object({
  username: z.string().min(1), session: z.string().min(1),
  password: z.string().min(8), confirmPassword: z.string(),
}).refine(data => data.password === data.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });
