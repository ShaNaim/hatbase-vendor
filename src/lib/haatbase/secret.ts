import 'server-only'
import { publicEnv } from '@/lib/env/public'
import { serverEnv } from '@/lib/env/server'
import { createSecretClient } from './secret-client'

/** Server-only secret-key client. Throws `MissingKeyError` if HAATBASE_SECRET_KEY is unset. */
export function getSecretClient() {
  return createSecretClient({ apiUrl: publicEnv.apiUrl, secretKey: serverEnv.secretKey })
}
