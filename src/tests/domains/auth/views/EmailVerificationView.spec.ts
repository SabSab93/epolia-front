import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { readAccessToken, writeAccessToken } from '@/domains/auth/stores/sessionStorage'
import { createAppRouter } from '@/router'

vi.mock('@/domains/auth/stores/sessionStorage', () => ({
  readAccessToken: vi.fn(),
  writeAccessToken: vi.fn(),
}))

enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(readAccessToken).mockResolvedValue('stored-token')
  vi.mocked(writeAccessToken).mockResolvedValue()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

type Reply = () => Response | Promise<Response>

const account =
  (emailVerified: boolean, role = AccountRoleEnum.Customer) =>
  () =>
    Response.json({
      id: 'user-id',
      email: 'camille@example.fr',
      emailVerified,
      roles: [role],
    })

const routes = {
  me: '/api/auth/me',
  send: '/api/auth/email-verification',
  verify: '/api/auth/email-verification/verify',
} as const

// A fake server: each test changes its answers before acting on the page.
function stubApi() {
  const server: Record<keyof typeof routes, Reply> = {
    me: account(false),
    send: () => Response.json({ emailVerificationSent: true }, { status: 202 }),
    // Same answer as the back: 200 with the new state.
    verify: () => Response.json({ emailVerified: true }),
  }
  const fetchMock = vi.fn<typeof fetch>(async (url) => {
    const path = new URL(String(url)).pathname
    const route = (Object.keys(routes) as (keyof typeof routes)[]).find(
      (name) => routes[name] === path,
    )
    if (path === '/api/user-profiles/me') return Response.json({ city: null })
    if (path.startsWith('/api/student-'))
      return Response.json({ code: 'STUDENT_PROFILE_NOT_FOUND' }, { status: 404 })
    if (!route) throw new Error(`Unexpected request: ${path}`)
    return server[route]()
  })
  vi.stubGlobal('fetch', fetchMock)
  const callsTo = (path: string) =>
    fetchMock.mock.calls.filter(([url]) => new URL(String(url)).pathname === path)
  return { server, callsTo }
}

async function openVerification(beforeMount?: (auth: ReturnType<typeof useAuthStore>) => void) {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push({ name: 'email-verification' })
  beforeMount?.(useAuthStore(pinia))
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await flushPromises()
  const button = (label: string) =>
    wrapper.findAll('button').find((item) => item.text().startsWith(label))
  const codeInput = () => wrapper.get<HTMLInputElement>('input[name="code"]')
  const emailInput = () => wrapper.get<HTMLInputElement>('input[name="email"]')
  const edit = async () => {
    await button('Modifier l’adresse e-mail')!.trigger('click')
    await flushPromises()
  }
  return { router, wrapper, button, codeInput, emailInput, edit, auth: useAuthStore(pinia) }
}

it('sends the six digits, then leaves once the server reports the address confirmed', async () => {
  const { server, callsTo } = stubApi()
  const { router, wrapper, button, codeInput } = await openVerification()

  expect(wrapper.text()).toContain('Saisissez le code à 6 chiffres envoyé à camille@example.fr.')
  expect(wrapper.text()).toContain('Le code est valable 10 minutes.')
  expect(button('Vérifier')!.element.disabled).toBe(true)

  await codeInput().setValue('48291')
  expect(button('Vérifier')!.element.disabled).toBe(true)
  await codeInput().setValue('482917')
  expect(button('Vérifier')!.element.disabled).toBe(false)

  server.me = account(true)
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  const [, options] = callsTo(routes.verify)[0]!
  expect(options?.method).toBe('POST')
  expect(JSON.parse(String(options?.body))).toEqual({ code: '482917' })
  expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer stored-token')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
})

it('gives an actionable error without the remaining attempts and returns to the field', async () => {
  const { server } = stubApi()
  server.verify = () =>
    Response.json(
      { code: 'EMAIL_VERIFICATION_CODE_INVALID', attemptsRemaining: 4 },
      { status: 400 },
    )
  const { wrapper, codeInput } = await openVerification()

  await codeInput().setValue('482917')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.text()).toContain('Vérifiez le code saisi ou demandez un nouveau code.')
  expect(wrapper.text()).not.toContain('4 essais')
  expect(codeInput().attributes('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(codeInput().element)

  await codeInput().setValue('48291')
  expect(wrapper.text()).not.toContain('Vérifiez le code saisi ou demandez un nouveau code.')
})

it('blocks an expired code until a new one is requested', async () => {
  const { server, callsTo } = stubApi()
  server.verify = () => Response.json({ code: 'EMAIL_VERIFICATION_CODE_EXPIRED' }, { status: 410 })
  const { wrapper, button, codeInput } = await openVerification()

  await codeInput().setValue('482917')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.text()).toContain('Demandez un nouveau code pour continuer.')
  expect(codeInput().element.value).toBe('')
  expect(codeInput().element.disabled).toBe(true)
  expect(button('Vérifier')).toBeUndefined()

  await button('Recevoir un nouveau code')!.trigger('click')
  await flushPromises()

  expect(callsTo(routes.send)).toHaveLength(1)
  expect(wrapper.text()).toContain(
    'Nouveau code envoyé à camille@example.fr. Seul le dernier code reçu fonctionne.',
  )
  expect(codeInput().element.disabled).toBe(false)
  expect(document.activeElement).toBe(codeInput().element)
  expect(wrapper.text()).toContain('Renvoyer le code dans 1:00')
})

it('waits one minute after registration before offering a new code', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  stubApi()
  const { wrapper, button } = await openVerification((auth) => {
    auth.verificationEmailSent = true
    auth.setVerificationDelay(60)
  })

  expect(wrapper.text()).toContain('Nous avons envoyé un code à 6 chiffres à camille@example.fr.')
  expect(wrapper.text()).toContain('Vous n’avez rien reçu ?Renvoyer le code dans 1:00')
  expect(button('Renvoyer le code')).toBeUndefined()

  vi.advanceTimersByTime(60_000)
  await flushPromises()
  expect(button('Renvoyer le code')!.element.disabled).toBe(false)
})

it.each([
  [
    'a general rate limit',
    () => Response.json({ code: 'RATE_LIMITED' }, { status: 429 }),
    'Veuillez patienter avant de réessayer.',
  ],
  [
    'a missing address',
    () => Response.json({ code: 'EMAIL_REQUIRED' }, { status: 400 }),
    'Vérifiez votre adresse e-mail pour continuer.',
  ],
  [
    'a sending failure',
    () => Response.json({ code: 'EMAIL_SEND_FAILED' }, { status: 502 }),
    'L’envoi de l’e-mail est indisponible pour le moment. Réessayez plus tard.',
  ],
  [
    'a network error',
    () => Promise.reject(new TypeError('offline')),
    'Envoi non confirmé. Vérifiez votre connexion, puis réessayez.',
  ],
])('explains %s when asking for a new code', async (_case, reply, message) => {
  const { server } = stubApi()
  server.send = reply
  const { wrapper, button } = await openVerification()

  await button('Renvoyer le code')!.trigger('click')
  await flushPromises()

  expect(wrapper.text()).toContain(message)
  expect(button('Renvoyer le code')!.element.disabled).toBe(false)
})

it('keeps the code and explains a network error while verifying', async () => {
  const { server } = stubApi()
  server.verify = () => Promise.reject(new TypeError('offline'))
  const { router, wrapper, codeInput } = await openVerification()

  await codeInput().setValue('482917')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('email-verification')
  expect(wrapper.text()).toContain('Vérification non confirmée.')
  expect(codeInput().element.value).toBe('482917')
})

it('leaves the page when the address is already confirmed', async () => {
  const { server } = stubApi()
  server.me = account(true)
  const { router } = await openVerification()

  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
})

it('returns to the login page when the session has expired', async () => {
  const { server } = stubApi()
  const { router, wrapper, codeInput } = await openVerification()
  server.verify = () => Response.json({}, { status: 401 })

  await codeInput().setValue('482917')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  await flushPromises()
  expect(wrapper.text()).toContain('Votre session a expiré.')
})

it('asks for a new code when the registration e-mail could not be sent', async () => {
  stubApi()
  const { wrapper, button } = await openVerification((auth) => {
    auth.verificationEmailSent = false
  })

  expect(wrapper.text()).toContain(
    'Votre compte est créé, mais le code n’a pas pu être envoyé à camille@example.fr.',
  )
  expect(button('Renvoyer le code')!.element.disabled).toBe(false)
})

it('blocks a code used up after five wrong attempts until a new one is requested', async () => {
  const { server } = stubApi()
  server.verify = () =>
    Response.json({ code: 'EMAIL_VERIFICATION_TOO_MANY_ATTEMPTS' }, { status: 410 })
  const { wrapper, button, codeInput } = await openVerification()

  await codeInput().setValue('482917')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.text()).toContain('Demandez un nouveau code pour continuer.')
  expect(codeInput().element.disabled).toBe(true)
  expect(button('Recevoir un nouveau code')!.element.disabled).toBe(false)
})

it('keeps the session and explains a locked account when asking for a new code', async () => {
  const { server, callsTo } = stubApi()
  server.send = () => Response.json({ code: 'EMAIL_VERIFICATION_LOCKED' }, { status: 403 })
  const { router, wrapper, button } = await openVerification()

  await button('Renvoyer le code')!.trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.name).toBe('email-verification')
  expect(wrapper.text()).toContain('Pour continuer, contactez l’équipe Epolia.')
  expect(wrapper.text()).not.toContain('Trop de codes')
  expect(button('Renvoyer le code')).toBeUndefined()
  expect(callsTo(routes.send)).toHaveLength(1)
})

it('only suggests contacting the team once a replacement code cannot be requested', async () => {
  const { server } = stubApi()
  server.verify = () => Response.json({ code: 'EMAIL_VERIFICATION_CODE_EXPIRED' }, { status: 410 })
  server.send = () => Response.json({ code: 'EMAIL_VERIFICATION_LOCKED' }, { status: 403 })
  const { wrapper, button, codeInput } = await openVerification()

  await codeInput().setValue('482917')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  await button('Recevoir un nouveau code')!.trigger('click')
  await flushPromises()

  expect(wrapper.text()).toContain('Pour continuer, contactez l’équipe Epolia.')
  expect(button('Recevoir un nouveau code')).toBeUndefined()
  expect(wrapper.text()).not.toContain('Demandez un nouveau code pour continuer.')
})

it('starts the countdown when the server refuses a new code sent too soon', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  const { server } = stubApi()
  server.send = () =>
    Response.json(
      { code: 'EMAIL_VERIFICATION_RATE_LIMITED', retryAfterSeconds: 17 },
      { status: 429 },
    )
  const { wrapper, button } = await openVerification()

  await button('Renvoyer le code')!.trigger('click')
  await flushPromises()

  expect(wrapper.text()).toContain('Veuillez patienter avant de demander un nouveau code.')
  expect(wrapper.text()).toContain('Renvoyer le code dans 0:17')
  expect(button('Renvoyer le code')).toBeUndefined()
})

it('shows the confirmation even when the account cannot be read again afterwards', async () => {
  const { server } = stubApi()
  const { router, wrapper, codeInput } = await openVerification()
  server.me = () => Promise.reject(new TypeError('offline'))

  await codeInput().setValue('482917')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.text()).not.toContain('Vérification non confirmée.')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
})

it.each([false, true])(
  'starts onboarding only after email verification for a new student (verified: %s)',
  async (verified) => {
    const { server, callsTo } = stubApi()
    server.me = account(verified, AccountRoleEnum.Student)
    const { router, wrapper, button, codeInput } = await openVerification()
    if (!verified) {
      expect(button('Compléter mon profil étudiant en attendant')).toBeUndefined()
      expect(callsTo('/api/student-profiles/me')).toHaveLength(0)
      server.me = account(true, AccountRoleEnum.Student)
      await codeInput().setValue('482917')
      await wrapper.get('form').trigger('submit')
    }
    await vi.waitFor(() => expect(router.currentRoute.value.meta.studentStep).toBe('identity'))
    expect(wrapper.findAll('h1')).toHaveLength(1)
  },
)

it('keeps entered digits when cancelling a prefilled correction', async () => {
  const { callsTo } = stubApi()
  const { wrapper, button, codeInput, emailInput, edit } = await openVerification()
  await codeInput().setValue('482')
  await edit()
  expect(emailInput().element.value).toBe('camille@example.fr')
  expect(wrapper.findAll('button').filter((item) => item.text() === 'Annuler')).toHaveLength(1)
  expect(document.activeElement).toBe(emailInput().element)
  expect(button('Envoyer le code')!.element.disabled).toBe(true)
  await emailInput().setValue('other@example.fr')
  await button('Annuler')!.trigger('click')
  await flushPromises()
  expect(codeInput().element.value).toBe('482')
  expect(document.activeElement).toBe(codeInput().element)
  expect(wrapper.text()).toContain('camille@example.fr')
  expect(callsTo(routes.send)).toHaveLength(0)
})

it.each([true, false])(
  'updates the address, clears the previous code and handles delivery (%s)',
  async (sent) => {
    const { server, callsTo } = stubApi()
    const { wrapper, button, auth, codeInput, emailInput, edit } = await openVerification()
    await codeInput().setValue('123456')
    await edit()
    await emailInput().setValue('New@Example.fr')
    server.send = () => Response.json({ email: 'new@example.fr', emailVerificationSent: sent })
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    const [, options] = callsTo(routes.send)[0]!
    expect(options?.method).toBe('PATCH')
    expect(JSON.parse(String(options?.body))).toEqual({
      previousEmail: 'camille@example.fr',
      email: 'new@example.fr',
    })
    expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer stored-token')
    expect(auth.user).toMatchObject({
      email: 'new@example.fr',
      id: 'user-id',
      emailVerified: false,
    })
    expect(wrapper.text()).toContain('new@example.fr')
    expect(wrapper.text()).not.toContain('camille@example.fr')
    expect(codeInput().element.value).toBe('')
    expect(document.activeElement).toBe(codeInput().element)
    if (sent) expect(wrapper.text()).toContain('Renvoyer le code dans 1:00')
    else {
      expect(wrapper.text()).toContain('le code n’a pas pu être envoyé')
      expect(button('Renvoyer le code')!.element.disabled).toBe(false)
    }
  },
)

it.each([
  ['EMAIL_ALREADY_USED', 409],
  ['VALIDATION_ERROR', 400],
] as const)(
  'handles correction refusals alike without losing the account (%s)',
  async (code, status) => {
    const { server, callsTo } = stubApi()
    const { wrapper, emailInput, edit, auth } = await openVerification()
    await edit()
    await emailInput().setValue('invalid')
    await wrapper.get('form').trigger('submit')
    expect(emailInput().attributes('aria-invalid')).toBe('true')
    expect(callsTo(routes.send)).toHaveLength(0)
    server.send = () => Response.json({ code, message: 'private diagnostic' }, { status })
    await emailInput().setValue('taken@example.fr')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain(
      'Impossible de modifier votre adresse e-mail. Vérifiez votre saisie, puis réessayez.',
    )
    expect(wrapper.text()).not.toContain('private diagnostic')
    expect(document.activeElement).toBe(emailInput().element)
    expect(emailInput().element.value).toBe('taken@example.fr')
    expect(auth.user?.email).toBe('camille@example.fr')
    expect(document.activeElement).toBe(emailInput().element)
  },
)

it('uses the remaining server time across both forms and blocks early submission', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  const { server, callsTo } = stubApi()
  server.me = () =>
    Response.json({
      id: 'user-id',
      email: 'camille@example.fr',
      emailVerified: false,
      roles: [AccountRoleEnum.Customer],
      verificationRetryAfterSeconds: 19,
    })
  const { wrapper, emailInput, edit, button } = await openVerification()
  expect(wrapper.text()).toContain('Renvoyer le code dans 0:19')
  vi.advanceTimersByTime(6000)
  await edit()
  await emailInput().setValue('other@example.fr')
  expect(button('Envoyer le code dans 0:13')!.element.disabled).toBe(true)
  await wrapper.get('form').trigger('submit')
  expect(callsTo(routes.send)).toHaveLength(0)
  vi.advanceTimersByTime(13000)
  await flushPromises()
  expect(button('Envoyer le code')!.element.disabled).toBe(false)
})

it('does not imply the daily quota will reset in a minute', async () => {
  const { server } = stubApi()
  server.send = () => Response.json({ code: 'EMAIL_VERIFICATION_RATE_LIMITED' }, { status: 429 })
  const { wrapper, button } = await openVerification()
  await button('Renvoyer le code')!.trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Veuillez patienter avant de demander un nouveau code.')
  expect(wrapper.text()).not.toContain('dans 1:00')
})

it.each([409, 502])(
  'reloads a saved correction after an ambiguous response (%s)',
  async (status) => {
    const { server } = stubApi()
    const { wrapper, emailInput, edit, auth } = await openVerification()
    await edit()
    await emailInput().setValue('wrong@example.fr')
    server.send = () =>
      Response.json({ code: status === 409 ? 'EMAIL_CHANGED' : 'GATEWAY_ERROR' }, { status })
    server.me = () =>
      Response.json({
        id: 'user-id',
        email: 'current@example.fr',
        emailVerified: false,
        roles: [AccountRoleEnum.Customer],
      })
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(auth.user?.email).toBe('current@example.fr')
    expect(wrapper.text()).toContain('current@example.fr')
    expect(wrapper.text()).not.toContain('wrong@example.fr')
    expect(wrapper.text()).not.toContain('Vérifiez votre connexion')
  },
)

it('keeps the lock explanation in focus after cancelling a blocked correction', async () => {
  const { server } = stubApi()
  const { wrapper, button, emailInput, edit } = await openVerification()
  server.send = () => Response.json({ code: 'EMAIL_VERIFICATION_LOCKED' }, { status: 403 })
  await edit()
  await emailInput().setValue('other@example.fr')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(document.activeElement?.textContent).toContain(
    'Pour continuer, contactez l’équipe Epolia.',
  )
  await button('Annuler')!.trigger('click')
  await flushPromises()
  expect(document.activeElement?.textContent).toContain(
    'Pour continuer, contactez l’équipe Epolia.',
  )
  expect(button('Vérifier')).toBeUndefined()
})

it('focuses the expiration explanation after cancelling a correction', async () => {
  const { server } = stubApi()
  const { wrapper, button, edit, codeInput } = await openVerification()
  server.verify = () => Response.json({ code: 'EMAIL_VERIFICATION_CODE_EXPIRED' }, { status: 410 })
  await codeInput().setValue('482917')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  await edit()
  await button('Annuler')!.trigger('click')
  await flushPromises()
  expect(document.activeElement?.textContent).toContain('Demandez un nouveau code pour continuer.')
})

it('checks the actual address before announcing a resend', async () => {
  const { server } = stubApi()
  const { wrapper, button } = await openVerification()
  server.me = () =>
    Response.json({
      id: 'user-id',
      email: 'current@example.fr',
      emailVerified: false,
      roles: [AccountRoleEnum.Customer],
      verificationRetryAfterSeconds: 57,
    })
  await button('Renvoyer le code')!.trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Nouveau code envoyé à current@example.fr')
  expect(wrapper.text()).not.toContain('camille@example.fr')
  expect(wrapper.text()).toContain('Renvoyer le code dans 0:57')
})

it('keeps the entered code after a general rate limit without claiming a network failure', async () => {
  const { server } = stubApi()
  server.verify = () => Response.json({ code: 'RATE_LIMITED' }, { status: 429 })
  const { wrapper, codeInput } = await openVerification()
  await codeInput().setValue('482917')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(wrapper.text()).toContain('Veuillez patienter avant de réessayer.')
  expect(codeInput().element.value).toBe('482917')
})
