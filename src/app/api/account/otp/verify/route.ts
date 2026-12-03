import type { NextRequest } from 'next/server'
import { signInHandler } from '@/lib/session/account-handlers'

export const dynamic = 'force-dynamic'

export const POST = (request: NextRequest) => signInHandler(request, 'otp/verify')
