import { z } from 'zod'

const frontendEnvironmentSchema = z.object({
  VITE_API_URL: z.url().default('http://localhost:4000'),
})

const result = frontendEnvironmentSchema.safeParse(import.meta.env)

if (!result.success) {
  throw new Error(
    `Invalid frontend configuration: ${z.prettifyError(result.error)}`,
  )
}

export const frontendConfig = {
  apiUrl: result.data.VITE_API_URL.replace(/\/$/, ''),
}
