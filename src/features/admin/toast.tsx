'use client'

import { X } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'

type Toast = { id: number; kind: 'success' | 'error'; text: string }
type ToastApi = { success: (text: string) => void; error: (text: string) => void }

const ToastContext = createContext<ToastApi | null>(null)

const KEEP_MS = { success: 5000, error: 10000 } as const

/**
 * A short status line for every write. Successes use a polite live region and errors an
 * assertive one, so a screen reader hears each. Nothing here depends on colour alone.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const next = useRef(1)
  const dismiss = useCallback(
    (id: number) => setToasts((all) => all.filter((t) => t.id !== id)),
    [],
  )
  const push = useCallback(
    (kind: Toast['kind'], text: string) => {
      const id = next.current++
      setToasts((all) => [...all.slice(-3), { id, kind, text }])
      setTimeout(() => dismiss(id), KEEP_MS[kind])
    },
    [dismiss],
  )
  const api = useMemo<ToastApi>(
    () => ({ success: (t) => push('success', t), error: (t) => push('error', t) }),
    [push],
  )
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-3">
        {(['success', 'error'] as const).map((kind) => (
          <div
            key={kind}
            role={kind === 'error' ? 'alert' : 'status'}
            aria-live={kind === 'error' ? 'assertive' : 'polite'}
            className="flex w-full max-w-md flex-col gap-2"
          >
            {toasts
              .filter((t) => t.kind === kind)
              .map((t) => (
                <div
                  key={t.id}
                  data-testid={`toast-${kind}`}
                  className={`pointer-events-auto flex items-start gap-3 rounded-md border-2 bg-background p-3 shadow-lg ${kind === 'error' ? 'border-destructive' : 'border-accent'}`}
                >
                  <p className="flex-1 font-semibold">
                    <span className="sr-only">{kind === 'error' ? 'Error: ' : 'Done: '}</span>
                    {t.text}
                  </p>
                  <button
                    type="button"
                    onClick={() => dismiss(t.id)}
                    aria-label="Dismiss message"
                    className="-m-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-surface"
                  >
                    <X aria-hidden className="size-5" />
                  </button>
                </div>
              ))}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext)
  if (!api) throw new Error('useToast needs <ToastProvider>.')
  return api
}
