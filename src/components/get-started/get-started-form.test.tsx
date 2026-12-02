// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NextIntlClientProvider } from 'next-intl'
import en from '../../../messages/en.json'
import bn from '../../../messages/bn.json'
import { GetStartedForm } from './get-started-form'

const submit = vi.fn()
vi.mock('@/lib/access-request/submit', () => ({
  submitAccessRequest: (...a: unknown[]) => submit(...a),
}))
vi.mock('./plans', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  loadPlans: vi.fn(async () => [
    {
      slug: 'starter',
      name: 'Starter',
      description: null,
      badge: null,
      trialDays: 14,
      monthlyPrice: 99000,
    },
    {
      slug: 'growth',
      name: 'Growth',
      description: null,
      badge: 'Most popular',
      trialDays: 14,
      monthlyPrice: 249000,
    },
  ]),
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: Record<string, unknown>) => (
    <a href={href as string} {...rest}>
      {children as string}
    </a>
  ),
}))

function renderForm(locale: 'en' | 'bn' = 'en') {
  return render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'en' ? en : bn}
      timeZone="Asia/Dhaka"
    >
      <GetStartedForm />
    </NextIntlClientProvider>,
  )
}

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/Business name/), 'Mati & Moni (test)')
  await user.type(screen.getByLabelText(/Your name/), 'Moni Akter')
  await user.type(screen.getByLabelText(/^Email/), 'owner@example.com')
  await user.type(screen.getByLabelText(/^Phone/), '+8801712345678')
  await user.type(
    screen.getByLabelText(/What will you build/),
    'Handmade clay and jute goods for homes in Bangladesh.',
  )
  await user.type(screen.getByLabelText(/How many products/), '25')
}

describe('GetStartedForm', () => {
  beforeEach(() => submit.mockReset())

  it('preselects Growth and sends the plan', async () => {
    submit.mockResolvedValue({ status: 'received' })
    const user = userEvent.setup()
    renderForm()
    await waitFor(() => expect(screen.getByRole('radio', { name: /Growth/ })).toBeChecked())
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({
        planSlug: 'growth',
        expectedProductCount: 25,
        phone: '+8801712345678',
      }),
    )
    const heading = await screen.findByRole('heading', { name: 'Request received' })
    expect(heading).toHaveFocus()
    expect(screen.getByText(/Check your email/)).toBeInTheDocument()
    expect(screen.queryByText(/new/i)).toBeNull()
  })

  it('shows errors on the fields, links them with aria-describedby and focuses the first', async () => {
    const user = userEvent.setup()
    renderForm()
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    const name = screen.getByLabelText(/Business name/)
    expect(name).toHaveAttribute('aria-invalid', 'true')
    const errorId = name
      .getAttribute('aria-describedby')!
      .split(' ')
      .find((i) => i.endsWith('-error'))!
    expect(document.getElementById(errorId)).toHaveTextContent('This field is required.')
    await waitFor(() => expect(name).toHaveFocus())
    expect(submit).not.toHaveBeenCalled()
  })

  it('puts API field errors on their fields', async () => {
    submit.mockResolvedValue({ status: 'invalid', fields: { email: 'Invalid email address' } })
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(
      await screen.findByText(/The platform rejected this: Invalid email address/),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/^Email/)).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows the wait for a 429', async () => {
    submit.mockResolvedValue({ status: 'rate_limited', retryAfter: 1800 })
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText(/about 30 minutes/)).toBeInTheDocument()
  })

  it('keeps what was typed after a network failure', async () => {
    submit.mockResolvedValue({ status: 'network' })
    const user = userEvent.setup()
    renderForm()
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByText('We could not reach the platform')).toBeInTheDocument()
    expect(screen.getByLabelText(/Business name/)).toHaveValue('Mati & Moni (test)')
    expect(screen.getByLabelText(/^Email/)).toHaveValue('owner@example.com')
  })

  it('renders in Bengali', async () => {
    renderForm('bn')
    expect(screen.getByLabelText(/ব্যবসার নাম/)).toBeInTheDocument()
  })
})
