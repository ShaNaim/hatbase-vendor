/**
 * Plain secret-key client factory. It has no `server-only` marker so scripts
 * run by tsx (the seed script, in Phase 2) can import it. App code must go
 * through `secret.ts`, which is guarded and reads the key from the validated env.
 */
import { MissingKeyError } from './errors'
import { makeClient, type AdminPaths, type HaatbaseClient } from './client'

export function createSecretClient(options: {
  apiUrl: string
  secretKey: string | undefined
}): HaatbaseClient<AdminPaths> {
  if (!options.secretKey) throw new MissingKeyError('HAATBASE_SECRET_KEY')
  return makeClient<AdminPaths>(options.apiUrl, { Authorization: `Bearer ${options.secretKey}` })
}
