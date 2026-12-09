'use client'

import { Menu, X } from 'lucide-react'
import { useId, useState } from 'react'

/**
 * On a phone the sidebar's details sit behind a "Menu" button so the page starts with content;
 * from `md` up they are always shown. The button reports its state to assistive technology.
 */
export function ShellMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="absolute right-3 top-2 inline-flex min-h-11 items-center gap-2 rounded-md border-2 border-accent px-3 font-semibold text-accent md:hidden"
      >
        {open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
        Menu
      </button>
      <div id={id} className={open ? 'block' : 'hidden md:block'}>
        {children}
      </div>
    </>
  )
}
