'use client'

import { useState } from 'react'
import { navigate } from '@/lib/navigate'
import { Button } from '@/components/ui/button'

export function SignOutButton() {
  const [busy, setBusy] = useState(false)
  return (
    <Button
      variant="outline"
      className="w-full"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await fetch('/admin/api/logout', { method: 'POST', credentials: 'same-origin' })
        } finally {
          // The handler clears the cookies even when the API was unreachable.
          navigate('/admin/login?reason=signed-out')
        }
      }}
    >
      {busy ? 'Signing out…' : 'Sign out'}
    </Button>
  )
}
