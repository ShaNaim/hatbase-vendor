import { barGeometry } from '@/features/admin/dashboard'
import type { Sales } from '@/features/admin/types'
import { formatBdt, formatDate } from '@/lib/format'

const W = 600
const H = 160

/**
 * Revenue per day as plain SVG bars: one series, so no legend; the figures are in the table
 * under it and in each bar's title. The picture is a summary, never the only way to the numbers.
 */
export function SalesChart({ series }: { series: Sales['series'] }) {
  const values = series.map((p) => p.revenue)
  const bars = barGeometry(values, W, H)
  const max = Math.max(0, ...values)
  const label = (start: string) => formatDate(start, 'en', { day: 'numeric', month: 'short' })
  const total = values.reduce((a, b) => a + b, 0)
  const first = series[0]
  const last = series.at(-1)
  return (
    <figure>
      <svg
        viewBox={`0 0 ${W} ${H + 42}`}
        role="img"
        aria-label={`Revenue per day, ${first ? label(first.start) : ''} to ${last ? label(last.start) : ''}, ${formatBdt(total, 'en')} in all`}
        className="h-auto w-full"
      >
        <g transform="translate(0 18)">
          <line x1="0" x2={W} y1={H} y2={H} stroke="var(--color-border)" strokeWidth="2" />
          <line
            x1="0"
            x2={W}
            y1="1"
            y2="1"
            stroke="var(--color-border)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <text x="2" y="-5" fontSize="12" fill="var(--color-muted-foreground)">
            {formatBdt(max, 'en')}
          </text>
          {bars.map((b) => {
            const p = series[b.index]!
            return (
              <g key={p.start}>
                <rect x={b.x - 2} y="0" width={b.width + 4} height={H} fill="transparent">
                  <title>{`${label(p.start)}: ${formatBdt(p.revenue, 'en')}, ${p.ordersCount} order${p.ordersCount === 1 ? '' : 's'}`}</title>
                </rect>
                {b.height > 0 ? (
                  <rect
                    x={b.x}
                    y={b.y}
                    width={b.width}
                    height={b.height}
                    rx="4"
                    fill="var(--color-accent)"
                    pointerEvents="none"
                  />
                ) : null}
              </g>
            )
          })}
          {first ? (
            <text x="0" y={H + 18} fontSize="12" fill="var(--color-muted-foreground)">
              {label(first.start)}
            </text>
          ) : null}
          {last && series.length > 1 ? (
            <text
              x={W}
              y={H + 18}
              fontSize="12"
              textAnchor="end"
              fill="var(--color-muted-foreground)"
            >
              {label(last.start)}
            </text>
          ) : null}
        </g>
      </svg>
      <figcaption className="sr-only">Revenue per day</figcaption>
      <details className="mt-2">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accent">
          Show as a table
        </summary>
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th scope="col" className="py-1 pr-3">
                  Day
                </th>
                <th scope="col" className="py-1 pr-3">
                  Orders
                </th>
                <th scope="col" className="py-1 text-right">
                  Revenue
                </th>
              </tr>
            </thead>
            <tbody>
              {series.map((p) => (
                <tr key={p.start} className="border-t border-border">
                  <th scope="row" className="py-1 pr-3 font-normal">
                    {label(p.start)}
                  </th>
                  <td className="py-1 pr-3">{p.ordersCount}</td>
                  <td className="py-1 text-right">{formatBdt(p.revenue, 'en')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
