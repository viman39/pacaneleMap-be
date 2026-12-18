import * as z from "zod";
export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});
export const newPasswordSchema = z
  .object({
    username: z.string().min(1),
    session: z.string().min(1),
    password: z.string().min(8),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({ email: z.email() });
export const resetPasswordSchema = z
  .object({
    email: z.email(),
    code: z.string().trim().min(1, "Introdu codul primit").max(2048),
    password: z
      .string()
      .min(8, "Parola trebuie să aibă cel puțin 8 caractere")
      .max(256),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Parolele nu coincid",
    path: ["confirmPassword"],
  });
