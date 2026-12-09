import type { NextRequest } from 'next/server'
import { handleStaffRequest } from '@/lib/session/staff-handler'

export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ path: string[] }> }

/** One handler for every staff call to `/v1/admin/*`; the rule table decides what passes. */
async function handle(request: NextRequest, context: Context) {
  const { path } = await context.params
  return handleStaffRequest(request, path)
}

export const GET = handle
export const POST = handle
export const PUT = handle
export const PATCH = handle
export const DELETE = handle
