'use client'

import { Check, Copy } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useState } from 'react'
import { Button } from '@/components/ui/button'

/**
 * Shows a secret exactly once. It lives only in the props of this dialog (which the caller holds
 * in component state), never in the query cache, a URL or storage. It cannot be dismissed by a
 * stray click or Escape: the person presses "I have saved it", and the caller then drops it.
 */
export function SecretDialog({
  secret,
  title,
  label,
  children,
  envLine,
  onDone,
}: {
  secret: string | null
  title: string
  /** What the secret is, for the box and the copy button ("Secret key", "Signing secret"). */
  label: string
  /** Instructions under the secret. */
  children?: React.ReactNode
  /** Optional ready-made line to copy (`HAATBASE_WEBHOOK_SECRET=…`). */
  envLine?: string
  onDone: () => void
}) {
  return (
    <Dialog.Root open={secret !== null} onOpenChange={() => undefined}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-foreground/50" />
        <Dialog.Content
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed left-1/2 top-1/2 z-40 max-h-[90vh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border-2 border-border bg-background p-5 shadow-xl"
        >
          <Dialog.Title className="text-xl font-bold">{title}</Dialog.Title>
          <Dialog.Description className="mt-1 font-semibold text-destructive">
            This is the only time it is shown. Copy it now and keep it somewhere safe.
          </Dialog.Description>
          {secret !== null ? (
            <div className="mt-4 space-y-3">
              <p className="font-semibold">{label}</p>
              <code
                data-testid="one-time-secret"
                className="block break-all rounded bg-surface px-3 py-2"
              >
                {secret}
              </code>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={secret} label={`Copy the ${label.toLowerCase()}`} />
                {envLine ? (
                  <CopyButton
                    text={envLine.replace('{secret}', () => secret)}
                    label="Copy as an environment line"
                  />
                ) : null}
              </div>
              {children ? <div className="text-sm">{children}</div> : null}
            </div>
          ) : null}
          <div className="mt-5 flex justify-end">
            <Button type="button" onClick={onDone}>
              I have saved it
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      className="min-h-11"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } catch {
          setCopied(false)
        }
      }}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      <span>{copied ? 'Copied' : label}</span>
    </Button>
  )
}
