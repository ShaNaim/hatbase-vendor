// Compile-time checks, run by `pnpm typecheck`: wrong-area paths are type errors.
import { createAnonymousClient, createPublicClient } from './public'
import { createSecretClient } from './secret-client'

const pub = createPublicClient({ publishableKey: 'pk_test_x' })
const anon = createAnonymousClient()
const admin = createSecretClient({ apiUrl: '', secretKey: 'sk_test_x' })

export async function typeChecks() {
  await pub.GET('/v1/store/info')
  await anon.GET('/v1/public/plans')
  await admin.GET('/v1/admin/store')
  // @ts-expect-error admin paths are not on the public client
  await pub.GET('/v1/admin/store')
  // @ts-expect-error store paths need a publishable key, so not on the anonymous client
  await anon.GET('/v1/store/info')
  // @ts-expect-error store paths are not on the admin client
  await admin.GET('/v1/store/info')
}
