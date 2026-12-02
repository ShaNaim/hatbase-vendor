import { z } from 'zod'

/** Empty strings count as unset, so `FOO=` in an env file behaves like no line at all. */
export const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

export const optionalString = <T extends z.ZodType>(schema: T) =>
  z.preprocess(emptyToUndefined, schema.optional())

export const urlString = (name: string) =>
  z.string({ error: `${name} must be a string` }).refine(
    (v) => {
      try {
        const u = new URL(v)
        return u.protocol === 'http:' || u.protocol === 'https:'
      } catch {
        return false
      }
    },
    { error: `${name} must be an absolute http(s) URL` },
  )

export class EnvError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EnvError'
  }
}

/**
 * Runs a schema over raw env values and throws an error that names each bad
 * variable. Values are never printed: they may be secrets.
 */
export function parseEnv<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const result = schema.safeParse(raw)
  if (result.success) return result.data
  const lines = result.error.issues.map((issue) => {
    const name = issue.path.join('.') || 'environment'
    return `  - ${name}: ${issue.message}`
  })
  throw new EnvError(`Invalid environment variables:\n${lines.join('\n')}`)
}
