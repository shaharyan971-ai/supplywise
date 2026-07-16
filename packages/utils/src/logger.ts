import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "password",
      "credentials",
      "accessToken",
      "*.password",
      "*.credentials",
      "*.accessToken",
      "*.secret",
      "*.token",
    ],
    censor: "[REDACTED]",
  },
  // Use standard console/stdout writing to ensure thread stability in development
  // under Next.js dev server.
});

export type Logger = typeof logger;
