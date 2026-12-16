import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it } from 'vitest'
import { SessionProvider } from '@/lib/session'
import { clearAuth } from '@/lib/auth-state'
import PlansPage from '../PlansPage'

afterEach(() => {
  clearAuth({ verified: true })
})

async function showPlans(
  options: {
    theme?: string | null
    title?: string
    total?: number
    retired?: boolean
  } = {},
) {
  clearAuth({ verified: true })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  const plan = {
    id: 42,
    card_theme: options.theme === undefined ? 'cobalt' : options.theme,
    title: options.title ?? 'Renamed card',
    subtitle: 'Live plan details',
    price_amount: 2.5,
    currency: 'USD',
    duration_unit: 'hour',
    duration_value: 24,
    total_amount: options.total ?? 5000000,
    quota_reset_period: 'never',
    allowed_token_groups: 'default',
    allow_wallet_overflow: false,
    allow_balance_pay: true,
  }
  client.setQueryData(['status'], {
    system_name: 'Fixture',
    quota_per_unit: 500000,
    quota_display_type: 'USD',
  })
  client.setQueryData(
    ['plans'],
    options.retired
      ? []
      : [{ plan }, { plan: { ...plan, id: 43, card_theme: 'sand', title: '爽蹬卡' } }],
  )
  const subscription = {
    id: 7,
    plan_id: 42,
    status: 'active',
    amount_total: 5000000,
    amount_used: 700000,
    start_time: 1790000000,
    end_time: 1990000000,
    next_reset_time: 0,
    allowed_token_groups: 'default',
    allow_wallet_overflow: false,
  }
  client.setQueryData(['subscriptions'], {
    billing_preference: 'subscription_first',
    subscriptions: [{ subscription, card_theme: plan.card_theme }],
    all_subscriptions: [
      { subscription, card_theme: plan.card_theme },
      { subscription: { ...subscription, id: 8, status: 'expired' }, card_theme: plan.card_theme },
    ],
  })
  client.setQueryData(['topup-info'], { pay_methods: [] })
  const language = createInstance()
  await language.init({ lng: 'en', resources: { en: { translation: {} } } })
  return render(
    <I18nextProvider i18n={language}>
      <QueryClientProvider client={client}>
        <SessionProvider>
          <PlansPage />
        </SessionProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

it('uses the configured ID after renaming and does not style a matching title with another ID', async () => {
  const view = await showPlans()
  const faces = view.container.querySelectorAll('.membership-card')
  expect(faces).toHaveLength(2)
  expect(faces[0]).toHaveTextContent('Renamed card')
  expect(faces[0]).not.toHaveTextContent('爽蹬卡')
  expect(within(faces[0] as HTMLElement).getByText('$10.00')).toBeVisible()
  expect(within(faces[0] as HTMLElement).getByText('24 hour')).toBeVisible()
  expect(screen.getAllByRole('button', { name: 'Buy' })).toHaveLength(2)
  expect(screen.getByRole('heading', { name: 'My cards' })).toBeVisible()
  const card = faces[0].closest('.plan-card') as HTMLElement
  expect(within(card).getAllByText('$10.00')).toHaveLength(1)
  expect(within(card).getAllByText('24 hour')).toHaveLength(1)
  expect(within(card).getByText('Requests stop when allowance runs out')).toBeVisible()
  await userEvent.click(within(card).getByRole('button', { name: 'Buy' }))
  const dialog = await screen.findByRole('dialog', { name: 'Confirm your card' })
  expect(within(dialog).getByRole('button', { name: 'Confirm purchase' })).toBeVisible()
})

it('keeps active and expired card identity when the public plan is unavailable', async () => {
  const view = await showPlans({ retired: true })
  expect(
    view.container.querySelector('.active-plan-item[data-plan-appearance="cobalt"]'),
  ).not.toBeNull()
  expect(
    view.container.querySelector('.plan-history-item[data-plan-appearance="cobalt"]'),
  ).not.toBeNull()
  expect(screen.getByText('$8.60')).toBeVisible()
  expect(screen.getAllByText('Plan #42')).toHaveLength(2)
})

it('shows unlimited allowance rather than a zero balance on the card face', async () => {
  const view = await showPlans({ total: 0 })
  expect(view.container.querySelector('.membership-card')).toHaveTextContent('Unlimited allowance')
})

it.each([null, '', 'auto', 'unknown'])(
  'uses automatic cards when server theme is missing or unrecognized: %s',
  async (theme) => {
    const view = await showPlans({ theme })
    expect(view.container.querySelectorAll('.membership-card')).toHaveLength(2)
    expect(view.container.querySelector('[data-plan-appearance="cobalt"]')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Buy' })).toHaveLength(2)
  },
)

it('opens the existing purchase confirmation for a card without a special ID', async () => {
  const view = await showPlans({ theme: null })
  const cards = view.container.querySelectorAll('.plan-card')
  await userEvent.click(within(cards[1] as HTMLElement).getByRole('button', { name: 'Buy' }))
  const dialog = await screen.findByRole('dialog', { name: 'Confirm your card' })
  expect(within(dialog).getByText('爽蹬卡 · $2.50')).toBeVisible()
  expect(within(dialog).getByRole('button', { name: 'Confirm purchase' })).toBeVisible()
})

it.each(['cobalt', 'sand', 'sage', 'graphite'])(
  'uses server theme %s in catalog and owned cards',
  async (theme) => {
    const view = await showPlans({ theme })
    expect(view.container.querySelector('.plan-card')).toHaveAttribute(
      'data-plan-appearance',
      theme,
    )
    expect(view.container.querySelector('.active-plan-item')).toHaveAttribute(
      'data-plan-appearance',
      theme,
    )
  },
)
