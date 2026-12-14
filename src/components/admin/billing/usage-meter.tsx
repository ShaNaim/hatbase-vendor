import type { Meter } from '@/features/admin/billing'
import { cn } from '@/lib/utils'

const BAR = {
  ok: 'bg-accent',
  near: 'bg-primary',
  full: 'bg-primary',
  over: 'bg-destructive',
  unlimited: 'bg-accent',
  untracked: 'bg-accent',
} as const

/**
 * One usage meter. The numbers and the status are text, so the bar's colour is never the only
 * signal; the bar itself is a real `<progress>`-style meter for screen readers.
 */
export function UsageMeter({ meter }: { meter: Meter }) {
  const percent = Math.round(meter.ratio * 100)
  return (
    <li
      className={cn(
        'rounded-md border-2 p-3',
        meter.state === 'over' ? 'border-destructive' : 'border-border',
      )}
      data-testid="usage-meter"
      data-state={meter.state}
    >
      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
        <span className="font-semibold">{meter.name}</span>
        <span>{meter.text}</span>
      </div>
      {meter.state !== 'untracked' && meter.state !== 'unlimited' ? (
        <div
          role="meter"
          aria-label={`${meter.name} used`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${meter.text}${meter.status ? `. ${meter.status}` : ''}`}
          className="mt-2 h-3 w-full overflow-hidden rounded-full bg-surface"
        >
          <div className={cn('h-full', BAR[meter.state])} style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      {meter.status ? <p className="mt-1 text-sm font-semibold">{meter.status}</p> : null}
    </li>
  )
}
