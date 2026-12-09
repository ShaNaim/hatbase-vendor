import { describe, expect, it } from 'vitest'
import { emailTemplate, notificationSettings, recipient } from '@/test/settings-fixtures'
import {
  groupSettings,
  groupTemplates,
  senderSchema,
  toggleBody,
  toSenderBody,
  templateSchema,
} from './settings-notifications'
import { codeSchema, recipientSchema, toCodeBody, toRecipientBody } from './settings-recipients'

describe('notification toggles', () => {
  it('groups one audience by event, email before WhatsApp', () => {
    const groups = groupSettings(notificationSettings(), 'customer')
    expect(groups).toHaveLength(1)
    expect(groups[0]?.entries.map((e) => e.channel)).toEqual(['email', 'whatsapp'])
    expect(groupSettings(notificationSettings(), 'staff').map((g) => g.eventKey)).toEqual([
      'order.created',
    ])
  })
  it('changes exactly one entry', () => {
    expect(toggleBody(notificationSettings()[0]!, true)).toEqual({
      settings: [
        { eventKey: 'order.confirmed', channel: 'whatsapp', audience: 'customer', enabled: true },
      ],
    })
  })
})

describe('email sender', () => {
  it('accepts empty values, which become null', () => {
    expect(senderSchema.safeParse({ fromName: '', replyTo: '' }).success).toBe(true)
    expect(toSenderBody({ fromName: ' ', replyTo: '' })).toEqual({ fromName: null, replyTo: null })
    expect(toSenderBody({ fromName: ' Mati ', replyTo: 'a@b.example' })).toEqual({
      fromName: 'Mati',
      replyTo: 'a@b.example',
    })
  })
  it('refuses quotes, angle brackets and a bad address', () => {
    for (const bad of ['A "B"', 'A <b>', 'x'.repeat(81)])
      expect(senderSchema.safeParse({ fromName: bad, replyTo: '' }).success, bad).toBe(false)
    expect(senderSchema.safeParse({ fromName: '', replyTo: 'nope' }).success).toBe(false)
  })
})

describe('templates', () => {
  it('needs all three parts', () => {
    expect(templateSchema.safeParse({ subject: 's', html: 'h', text: 't' }).success).toBe(true)
    for (const k of ['subject', 'html', 'text'])
      expect(
        templateSchema.safeParse({ subject: 's', html: 'h', text: 't', [k]: ' ' }).success,
        k,
      ).toBe(false)
  })
  it('puts both languages of an event in one row, named by what it does', () => {
    const rows = groupTemplates(
      [
        emailTemplate(),
        emailTemplate({ locale: 'bn' }),
        emailTemplate({ eventKey: 'staff.order.created' }),
      ],
      notificationSettings(),
    )
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ eventKey: 'order.confirmed', label: 'Order confirmed' })
    expect(rows[0]?.bn?.locale).toBe('bn')
    expect(rows[1]).toMatchObject({ eventKey: 'staff.order.created', label: 'New order' })
  })
})

describe('test recipients', () => {
  it('checks an email or a phone, and sends the phone as E.164', () => {
    expect(recipientSchema.safeParse({ channel: 'email', address: 'a@b.example' }).success).toBe(
      true,
    )
    expect(recipientSchema.safeParse({ channel: 'email', address: '01712345678' }).success).toBe(
      false,
    )
    expect(recipientSchema.safeParse({ channel: 'whatsapp', address: 'a@b.example' }).success).toBe(
      false,
    )
    expect(toRecipientBody({ channel: 'whatsapp', address: '01700000001' })).toEqual({
      channel: 'whatsapp',
      address: '+8801700000001',
    })
    expect(toRecipientBody({ channel: 'email', address: ' a@b.example ' })).toEqual({
      channel: 'email',
      address: 'a@b.example',
    })
  })
  it('takes a 6-digit code, also typed in Bengali digits or with a space', () => {
    expect(codeSchema.safeParse({ code: '123456' }).success).toBe(true)
    expect(codeSchema.safeParse({ code: '12345' }).success).toBe(false)
    expect(toCodeBody('১২৩ ৪৫৬')).toEqual({ code: '123456' })
  })
  it('has a fixture that is unverified', () => {
    expect(recipient().verified).toBe(false)
  })
})
