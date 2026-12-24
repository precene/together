import { z } from "zod";

export const sessionIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9]{6}$/, "Session ID must be six Base62 characters");
