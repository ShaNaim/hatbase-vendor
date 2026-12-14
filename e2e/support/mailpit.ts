/**
 * Mailpit helpers for the e2e specs. In test mode the API sends WhatsApp messages and emails
 * to a Mailpit inbox, so the specs read the codes from there.
 *
 * The pattern that avoids races: take a snapshot of the message ids BEFORE the action that
 * sends a message (`seenMessages`), then read only a message that is not in the snapshot
 * (`mailTo`). Older messages hold older codes.
 */
export const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025'

/** The Mailpit address that receives the WhatsApp messages sent to `phone`. */
export function whatsappMailbox(phone: string): string {
  return `${phone.replace(/\D/g, '')}@whatsapp.devsink.local`
}

/** Ids of the messages to `address` that are already in Mailpit, so a new code can be told apart. */
export async function seenMessages(address: string): Promise<Set<string>> {
  const found = (await (
    await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}&limit=50`)
  ).json()) as { messages?: { ID: string }[] }
  return new Set((found.messages ?? []).map((m) => m.ID))
}

/**
 * The first match of `pattern` (group 1) in a message to `address`, newest first. Messages whose
 * id is in `used` are skipped, and the id of the message a code comes from is added to it, so a
 * second call waits for a NEWER message instead of reading the first one again.
 */
export async function mailTo(
  address: string,
  pattern: RegExp,
  used: Set<string> = new Set(),
): Promise<string | null> {
  for (let i = 0; i < 30; i++) {
    const found = (await (
      await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}&limit=10`)
    ).json()) as { messages?: { ID: string }[] }
    for (const { ID } of found.messages ?? []) {
      if (used.has(ID)) continue
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${ID}`)).json()) as {
        Text: string
      }
      const hit = pattern.exec(msg.Text)?.[1]
      if (hit) {
        used.add(ID)
        return hit
      }
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  return null
}

/** The six-digit code in the first new WhatsApp message to `phone`. */
export function whatsappCode(phone: string, seen: Set<string>): Promise<string | null> {
  return mailTo(whatsappMailbox(phone), /\b(\d{6})\b/, seen)
}
