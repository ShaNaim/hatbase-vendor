import { formatDate } from '@/lib/format'
import type { LiveMode, Onboarding } from './types'

/** Where each checklist item is finished. An item the panel does not know has no link. */
const ITEM_LINKS: Record<string, { href: string; hint: string }> = {
  store_profile_completed: {
    href: '/admin/settings/store',
    hint: 'Fill in the store profile in Settings',
  },
  api_key_used: { href: '/admin/developers', hint: 'Make a first call with an API key' },
  live_mode_requested: { href: '#live-mode', hint: 'Request live mode below' },
  owner_activated: { href: '/admin/settings/staff', hint: 'See who can sign in' },
}

export type ChecklistItem = {
  key: string
  label: string
  done: boolean
  href: string | null
  hint: string | null
}

export type Checklist = { items: ChecklistItem[]; done: number; total: number; complete: boolean }

export function checklist(data: Onboarding): Checklist {
  const items = data.items.map((i) => ({
    key: i.key,
    label: i.label,
    done: i.done,
    href: ITEM_LINKS[i.key]?.href ?? null,
    hint: ITEM_LINKS[i.key]?.hint ?? null,
  }))
  const done = items.filter((i) => i.done).length
  return { items, done, total: items.length, complete: items.length > 0 && done === items.length }
}

export type LiveModeView = {
  state: LiveMode['status']
  title: string
  lines: string[]
  /** The request button is offered only from these two states. */
  canRequest: boolean
}

export function liveModeView(data: LiveMode): LiveModeView {
  const req = data.request
  switch (data.status) {
    case 'requested':
      return {
        state: 'requested',
        title: 'Live mode: waiting for review',
        lines: [
          req
            ? `You asked on ${formatDate(req.createdAt, 'en')}. The Haatbase team is reviewing it.`
            : 'The Haatbase team is reviewing your request.',
          'You will not need to do anything. Once it is approved you can make live keys in Developers.',
        ],
        canRequest: false,
      }
    case 'approved':
      return {
        state: 'approved',
        title: 'Live mode: approved',
        lines: [
          'You can make live keys in Developers and switch between Test and Live in the header.',
        ],
        canRequest: false,
      }
    case 'rejected':
      return {
        state: 'rejected',
        title: 'Live mode: not approved',
        lines: [
          req?.reviewNote ? `Reason given: ${req.reviewNote}` : 'The request was not approved.',
          'Fix what was asked, then request it again.',
        ],
        canRequest: true,
      }
    default:
      return {
        state: 'not_requested',
        title: 'Live mode: off',
        lines: [
          'The store is in test mode: no real orders or messages. Request live mode when you are ready to sell.',
        ],
        canRequest: true,
      }
  }
}

export type LiveModeRequest = {
  title: string
  lines: string[]
  confirmLabel: string
  /** The call the confirm button sends. Building it sends nothing. */
  request: { method: 'POST'; path: 'live-mode/request'; body: { message?: string } }
}

/** What requesting live mode tells the staff member first, and the call it makes. */
export function liveModeRequest(message: string): LiveModeRequest {
  const text = message.trim().slice(0, 2000)
  return {
    title: 'Request live mode?',
    lines: [
      'The Haatbase team reviews the store. The store must meet its checks first, and the answer lists any that fail.',
      'Nothing changes for your customers until it is approved. After that you can make live keys.',
    ],
    confirmLabel: 'Send the request',
    request: {
      method: 'POST',
      path: 'live-mode/request',
      body: text ? { message: text } : {},
    },
  }
}
