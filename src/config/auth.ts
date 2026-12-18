export const authConfig = {
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
  secureCookies: process.env.NODE_ENV === "production",
  sessionSeconds: 7 * 24 * 60 * 60,
};
