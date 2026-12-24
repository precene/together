import { z } from "zod";

const environmentSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4_000),
  FRONTEND_ORIGIN: z.url().default("http://localhost:3000"),
  DATABASE_URL: z.url(),
  SESSION_CLEANUP_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(1_000)
    .default(60_000),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
});

export type AppConfig = {
  nodeEnv: z.infer<typeof environmentSchema>["NODE_ENV"];
  host: string;
  port: number;
  frontendOrigin: string;
  databaseUrl: string;
  sessionCleanupIntervalMilliseconds: number;
  trustProxy: number;
  logLevel: z.infer<typeof environmentSchema>["LOG_LEVEL"];
};

export function loadConfig(
  environment: NodeJS.ProcessEnv = process.env,
): AppConfig {
  const result = environmentSchema.safeParse(environment);

  if (!result.success) {
    const details = z.prettifyError(result.error);
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  return {
    nodeEnv: result.data.NODE_ENV,
    host: result.data.HOST,
    port: result.data.PORT,
    frontendOrigin: result.data.FRONTEND_ORIGIN,
    databaseUrl: result.data.DATABASE_URL,
    sessionCleanupIntervalMilliseconds: result.data.SESSION_CLEANUP_INTERVAL_MS,
    trustProxy: result.data.TRUST_PROXY,
    logLevel: result.data.LOG_LEVEL,
  };
}
