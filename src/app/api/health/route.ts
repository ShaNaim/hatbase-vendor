export const dynamic = 'force-dynamic'

/**
 * For a container or load balancer health check: answers 200 while this server is running.
 * It does not call the Haatbase API, so a slow or down API never makes the container "unhealthy".
 */
export function GET() {
  return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } })
}
