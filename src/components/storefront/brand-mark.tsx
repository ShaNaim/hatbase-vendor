/** A small pot with a stitched ring: clay and thread in one mark. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true" focusable="false">
      <circle cx="20" cy="20" r="19" fill="var(--color-primary)" />
      <circle
        cx="20"
        cy="20"
        r="16"
        fill="none"
        stroke="var(--color-primary-foreground)"
        strokeWidth="1.5"
        strokeDasharray="3 2.5"
      />
      <path
        d="M14 14h12c0 0-1 2-1 4 3 1.5 4 4.5 4 7 0 3-3 5-9 5s-9-2-9-5c0-2.500 1-5.500 4-7 0-2-1-4-1-4Z"
        fill="var(--color-primary-foreground)"
      />
    </svg>
  )
}
