import { createPinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import App from '@/App.vue'
import { createAppRouter } from '@/router'

const studentId = '00000000-0000-4000-8000-000000000001'
const profilePath = '/etudiants/' + studentId
const detail = '/api/users/' + studentId + '/student-profile'
const conversation = {
  id: 'abcdef00-0000-4000-8000-000000000002',
  status: 'OPEN',
  createdAt: '2026-01-02T12:00:00.000Z',
  updatedAt: '2026-01-02T12:00:00.000Z',
  counterpart: { role: 'STUDENT', firstName: 'Léa' },
}
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
const action = (label: string) =>
  Array.from(document.querySelectorAll('button')).find(
    (node) => node.textContent?.trim() === label,
  )!
enableAutoUnmount(afterEach)
afterEach(() => {
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

async function browse(
  member?: 'verified' | 'pending' | 'owner' | 'student' | 'both',
  verifiedLogin = true,
) {
  const user = {
    id: member === 'owner' ? studentId : 'member',
    email: 'qa@example.test',
    emailVerified: member !== 'pending',
    status: 'ACTIVE',
    roles:
      member === 'both'
        ? ['STUDENT', 'CUSTOMER']
        : member === 'owner' || member === 'student'
          ? ['STUDENT']
          : ['CUSTOMER'],
  }
  if (member) sessionStorage.setItem('epolia.access-token', 'member-token')
  let withdrawn = false
  let expired = false
  const calls: string[] = []
  const open = vi.fn<(options?: RequestInit) => Promise<Response>>(async () =>
    Response.json(conversation),
  )
  const thread = vi.fn(async () => Response.json(conversation))
  const messages = vi.fn(async () => Response.json({ items: [], nextCursor: null }))
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url, options) => {
      const path = new URL(String(url)).pathname
      calls.push(path)
      if (path === '/api/conversations') return open(options)
      if (path.startsWith('/api/conversations/')) {
        expect(new URL(String(url)).search).toBe('?role=CUSTOMER')
        expect(options?.cache).toBe('no-store')
        if (path === '/api/conversations/' + conversation.id) return thread()
        if (path === '/api/conversations/' + conversation.id + '/messages') return messages()
      }
      if (path === detail)
        return withdrawn
          ? new Response(null, { status: 404 })
          : Response.json({
              userId: studentId,
              description: 'Présentation',
              status: 'VISIBLE',
              publicIdentity: {
                firstName: 'Léa',
                lastNameInitial: 'D',
                city: 'Grenoble',
                travelRadiusKm: 5,
              },
              services: [
                { id: 'hors-cesu-192', label: 'Cours', pricingType: 'HOURLY', priceCents: 1900 },
              ],
            })
      if (path === '/api/auth/me') return Response.json(user)
      if (path === '/api/student-profiles') return Response.json({ items: [], nextCursor: null })
      if (path === '/api/auth/registration/request') return new Response(null, { status: 202 })
      if (path === '/api/auth/registration/verify')
        return Response.json(
          verifiedLogin
            ? { next: 'REGISTER', registrationToken: 'A'.repeat(43) }
            : { next: 'LOGIN' },
        )
      if (path === '/api/auth/register' || path === '/api/auth/login') {
        const creating = path.endsWith('register')
        user.emailVerified = creating || verifiedLogin
        return Response.json({ user, accessToken: 'test-token' }, { status: creating ? 201 : 200 })
      }
      if (path === '/api/auth/email-verification/verify') {
        if (expired) return new Response(null, { status: 401 })
        user.emailVerified = true
        return Response.json({ emailVerified: true })
      }
      throw new Error('Unexpected request ' + path)
    }),
  )
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push(profilePath)
  const view = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await flushPromises()
  const input = (name: string) => view.get<HTMLInputElement>('input[name="' + name + '"]')
  async function authenticate(label: string) {
    action('Contacter').click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('register'))
    if (label === 'Se connecter') {
      await view.get('a[href^="/connexion"]').trigger('click')
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
    }
  }
  return {
    view,
    router,
    input,
    calls,
    open,
    thread,
    messages,
    auth: useAuthStore(pinia),
    authenticate,
    expire: () => {
      expired = true
    },
    withdraw: () => {
      withdrawn = true
    },
  }
}

it('takes a guest straight to customer registration and offers sign-in for the same profile', async () => {
  const { calls, router, view, authenticate } = await browse()
  expect(dialog()).toBeNull()
  await authenticate('S’inscrire')
  expect(router.currentRoute.value.query).toEqual({ role: 'CUSTOMER', contact: studentId })
  expect(view.get('a[href^="/connexion"]').attributes('href')).toContain('contact=' + studentId)
  expect(calls).toEqual([detail])
})

it.each([false, true])(
  'returns to the requested profile after login (withdrawn: %s)',
  async (gone) => {
    const { view, router, input, authenticate, withdraw, calls } = await browse()
    await authenticate('Se connecter')
    if (gone) withdraw()
    await input('email').setValue('qa@example.test')
    await input('password').setValue('password')
    await view.get('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(profilePath))
    await vi.waitFor(() =>
      expect(view.text()).toContain(gone ? 'Ce profil n’est plus disponible.' : 'Contacter'),
    )
    expect(calls).toEqual([detail, '/api/auth/login', detail])
  },
)

it('preserves the requested profile through registration, verification and the return to public browsing', async () => {
  const { router, view, input, authenticate, calls } = await browse()
  await authenticate('S’inscrire')
  await input('email').setValue('qa@example.test')
  await view.get('form').trigger('submit')
  await flushPromises()
  await input('code').setValue('482917')
  await view.get('form').trigger('submit')
  await flushPromises()
  expect(router.currentRoute.value.query.contact).toBe(studentId)
  expect(calls.filter((path) => path === detail)).toHaveLength(1)
  await input('firstName').setValue('Nina')
  await input('lastName').setValue('Martin')
  await input('birthDate').setValue('2000-01-01')
  await input('password').setValue('password')
  action('Lire les conditions générales d’utilisation').click()
  await flushPromises()
  action('Accepter').click()
  await flushPromises()
  await view.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(profilePath))
  expect(calls).not.toContain('/api/auth/email-verification/verify')
  await vi.waitFor(() => expect(view.text()).toContain('Contacter'))
  expect(calls.every((path) => path === detail || path.startsWith('/api/auth/'))).toBe(true)
})

it('keeps the contact through an existing account sign-in and its original verification', async () => {
  const { router, view, input, authenticate, calls } = await browse(undefined, false)
  await authenticate('S’inscrire')
  await input('email').setValue('qa@example.test')
  action('J’ai déjà un code').click()
  await flushPromises()
  await input('code').setValue('482917')
  await view.get('form').trigger('submit')
  await flushPromises()
  await view.get('a[href^="/connexion"]').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(router.currentRoute.value.query).toEqual({ contact: studentId })
  await input('email').setValue('qa@example.test')
  await input('password').setValue('password')
  await view.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('email-verification'))
  expect(router.currentRoute.value.query).toEqual({ contact: studentId })
  await input('code').setValue('384916')
  await view.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(profilePath))
  expect(calls).not.toContain('/api/auth/register')
})

it('keeps the requested student when the session expires during verification', async () => {
  const { router, view, input, expire } = await browse('pending')
  action('Contacter').click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('email-verification'))
  expect(router.currentRoute.value.query.contact).toBe(studentId)
  expire()
  await input('code').setValue('482917')
  await view.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(router.currentRoute.value.query).toEqual({ contact: studentId })
  await input('email').setValue('qa@example.test')
  await input('password').setValue('password')
  await view.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(profilePath))
  await vi.waitFor(() => expect(view.text()).toContain('Contacter'))
})

it('verifies a returning member before resuming the requested profile', async () => {
  const { router, view, input, authenticate } = await browse(undefined, false)
  await authenticate('Se connecter')
  await input('email').setValue('qa@example.test')
  await input('password').setValue('password')
  await view.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('email-verification'))
  await input('code').setValue('482917')
  await view.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(profilePath))
  await vi.waitFor(() => expect(view.text()).toContain('Contacter'))
})

it('never offers contact on the owner’s own profile', async () => {
  const { view } = await browse('owner')
  expect(view.text()).toContain('Léa D.')
  expect(view.text()).not.toContain('Contacter')
})

it('keeps the cancellation destination local, even with an invalid contact query', async () => {
  const { router, view } = await browse()
  await router.push({ name: 'login', query: { contact: 'https://example.test/' } })
  await flushPromises()
  await view.get('button').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
})

it('returns from registration without losing the requested profile or sending anything', async () => {
  const { view, router, authenticate, calls } = await browse()
  await authenticate('S’inscrire')
  await view.get('button').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(profilePath))
  await vi.waitFor(() => expect(view.text()).toContain('Léa D.'))
  expect(calls).toEqual([detail, detail])
})

async function showContact(label = 'Ouvrir la conversation') {
  const button = action('Contacter')
  button.focus()
  button.click()
  await vi.waitFor(() => expect(action(label)).toBeTruthy())
  return action(label)
}

it('confirms the customer space and reopens the same thread after a double press', async () => {
  const { open, auth, router, view, messages } = await browse('both')
  expect(auth.activeProfile).toBe(AccountRoleEnum.Student)
  const button = await showContact('Ouvrir en tant que particulier')
  expect(dialog()?.textContent).toContain('Contacter Léa')
  expect(dialog()?.textContent).toContain('prénom sera visible')
  expect(open).not.toHaveBeenCalled()
  button.click()
  button.click()
  await vi.waitFor(() => expect(view.get('h1').text()).toBe('Léa'))
  expect(router.currentRoute.value.params.conversationId).toBe(conversation.id)
  expect(auth.activeProfile).toBe(AccountRoleEnum.Customer)
  expect(view.text()).toContain('Aucun message')
  expect(open).toHaveBeenCalledTimes(1)
  const options = open.mock.calls[0]![0]!
  expect(options.method).toBe('POST')
  expect(JSON.parse(String(options.body))).toEqual({ studentId })
  expect(new Headers(options.headers).get('Authorization')).toBe('Bearer member-token')
  expect(options.cache).toBe('no-store')
  action('Retour à la fiche').click()
  await vi.waitFor(() => expect(action('Contacter')).toBeTruthy())
  const again = await showContact('Ouvrir en tant que particulier')
  again.click()
  await vi.waitFor(() => expect(view.get('h1').text()).toBe('Léa'))
  expect(router.currentRoute.value.params.conversationId).toBe(conversation.id)
  expect(open).toHaveBeenCalledTimes(2)
  expect(open.mock.calls[1]![0]?.body).toBe(options.body)
  expect(messages).toHaveBeenCalledTimes(2)
})

it('allows cancellation without creating a thread and restores focus', async () => {
  const { open } = await browse('verified')
  await showContact()
  action('Annuler').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(action('Contacter')))
  expect(open).not.toHaveBeenCalled()
})

it('does not open a customer conversation on a student-only account', async () => {
  const { view, open } = await browse('student')
  expect(view.text()).toContain('M’inscrire comme particulier')
  expect(action('Contacter')).toBeUndefined()
  expect(open).not.toHaveBeenCalled()
})

it.each(['open', 'thread', 'messages'] as const)(
  'returns to the profile after a 401 during %s without replaying the POST',
  async (step) => {
    const context = await browse('verified')
    const { open, router, view, input } = context
    context[step].mockResolvedValueOnce(new Response(null, { status: 401 }))
    const button = await showContact()
    button.click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
    expect(router.currentRoute.value.query).toEqual({ contact: studentId })
    await input('email').setValue('qa@example.test')
    await input('password').setValue('password')
    await view.get('form').trigger('submit')
    await vi.waitFor(() => expect(view.text()).toContain('Léa D.'))
    expect(router.currentRoute.value.path).toBe(profilePath)
    expect(dialog()).toBeNull()
    expect(open).toHaveBeenCalledTimes(1)
  },
)

it.each([
  ['ACCOUNT_SUSPENDED', 'Compte suspendu'],
  ['EXCHANGES_SUSPENDED', 'Échanges suspendus'],
  ['UNAVAILABLE', 'Compte indisponible'],
])('does not copy the profile name into a restricted conversation (%s)', async (status, label) => {
  const { view, thread } = await browse('verified')
  thread.mockResolvedValueOnce(Response.json({ ...conversation, status }))
  const button = await showContact()
  button.click()
  await vi.waitFor(() => expect(view.text()).toContain(label))
  expect(view.text()).not.toContain('Léa')
  expect(action('Ouvrir la conversation')).toBeUndefined()
})

it.each([
  [404, 'Ce profil n’est plus disponible.'],
  [403, 'compte particulier'],
  [429, 'Réessayez dans 2 minutes.'],
  [409, 'Réessayez dans un instant.'],
  [500, 'Réessayez dans un instant.'],
] as const)(
  'guides the customer after a %s without rendering the server response',
  async (status, label) => {
    const { open, view } = await browse('verified')
    open.mockResolvedValueOnce(
      Response.json({ message: 'internal detail', retryAfterSeconds: 61 }, { status }),
    )
    const button = await showContact()
    button.click()
    await vi.waitFor(() =>
      expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(label),
    )
    expect(dialog()?.textContent).not.toContain('internal detail')
    expect(dialog()?.contains(document.activeElement)).toBe(true)
    if (status === 404 || status === 403) {
      expect(action('Réessayer')).toBeUndefined()
      expect(action('Voir les étudiants')).toBeTruthy()
    } else {
      action('Réessayer').click()
      await vi.waitFor(() => expect(view.get('h1').text()).toBe('Léa'))
    }
  },
)

it.each([
  { id: 'invalid' },
  { status: 'UNKNOWN' },
  { counterpart: { role: 'CUSTOMER', firstName: 'Other' } },
])('rejects invalid conversation data (%j)', async (invalid) => {
  const { open } = await browse('verified')
  open.mockResolvedValueOnce(Response.json({ ...conversation, ...invalid }))
  const button = await showContact()
  button.click()
  await vi.waitFor(() => expect(dialog()?.textContent).toContain('Impossible d’ouvrir'))
  expect(dialog()?.textContent).not.toContain('Other')
})

it('discards late results after dismissal even if the request has reached the server', async () => {
  const { open } = await browse('verified')
  let resolve!: (value: Response) => void
  open.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done
    }),
  )
  const button = await showContact()
  button.click()
  await flushPromises()
  expect(button.disabled).toBe(true)
  expect(action('Annuler')).toBeUndefined()
  action('Fermer').click()
  await vi.waitFor(() => expect(dialog()).toBeNull())
  expect(open.mock.calls[0]![0]?.signal?.aborted).toBe(true)
  await showContact()
  resolve(Response.json(conversation))
  await flushPromises()
  expect(dialog()?.textContent).toContain('Contacter Léa')
  expect(action('Ouvrir la conversation')).toBeTruthy()
})

it('reloads a profile withdrawn while the customer was confirming', async () => {
  const { open, withdraw, view } = await browse('verified')
  const button = await showContact()
  withdraw()
  open.mockResolvedValueOnce(new Response(null, { status: 404 }))
  button.click()
  await vi.waitFor(() => expect(action('Voir les étudiants')).toBeTruthy())
  action('Fermer').click()
  await vi.waitFor(() => expect(view.text()).toContain('Ce profil n’est plus disponible.'))
  expect(view.text()).not.toContain('Léa')
  expect(action('Contacter')).toBeUndefined()
})

it('renders only the private response, masks withdrawn messages and clears the view on logout', async () => {
  const { view, thread, messages, auth, router } = await browse('verified')
  thread.mockResolvedValueOnce(
    Response.json({ ...conversation, counterpart: { role: 'STUDENT', firstName: null } }),
  )
  const first = {
    id: '00000000-0000-4000-8000-000000000003',
    mine: true,
    content: 'Bonjour',
    createdAt: conversation.createdAt,
    deletedAt: null,
  }
  messages.mockResolvedValueOnce(
    Response.json({
      items: [
        first,
        {
          ...first,
          id: '00000000-0000-4000-8000-000000000004',
          mine: false,
          content: 'texte masqué',
          deletedAt: conversation.createdAt,
        },
      ],
      nextCursor: first.id,
    }),
  )
  const button = await showContact()
  button.click()
  await vi.waitFor(() => expect(view.findAll('ol li')).toHaveLength(2))
  expect(view.get('ol').text()).toContain('Bonjour')
  expect(view.text()).toContain('Message retiré')
  expect(view.text()).not.toContain('texte masqué')
  expect(view.text()).not.toContain('Léa')
  expect(action('Messages précédents')).toBeTruthy()
  await auth.logout()
  await vi.waitFor(() => expect(view.text()).not.toContain('Bonjour'))
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(router.currentRoute.value.query).toEqual({})
})

it('rejects a mismatched thread and retries the read without a second POST', async () => {
  const { view, open, thread } = await browse('verified')
  thread.mockResolvedValueOnce(Response.json({ ...conversation, id: studentId }))
  const button = await showContact()
  button.click()
  await vi.waitFor(() => expect(action('Réessayer')).toBeTruthy())
  expect(view.get('h1').text()).toBe('Conversation')
  action('Réessayer').click()
  await vi.waitFor(() => expect(view.get('h1').text()).toBe('Léa'))
  expect(open).toHaveBeenCalledTimes(1)
})

it('loads a private link independently from the public profile and normalizes its ID', async () => {
  const { router, view, open } = await browse('verified')
  await router.push({
    name: 'customer-conversation',
    params: { conversationId: conversation.id.toUpperCase() },
    query: { contact: 'https://example.test/' },
  })
  await vi.waitFor(() => expect(view.get('h1').text()).toBe('Léa'))
  expect(action('Liste des étudiants')).toBeTruthy()
  expect(open).not.toHaveBeenCalled()
})

it.each(['student', 'pending'] as const)(
  'prevents a %s account from reading a direct link',
  async (member) => {
    const { router, thread, messages } = await browse(member)
    await router.push({
      name: 'customer-conversation',
      params: { conversationId: conversation.id },
    })
    expect(router.currentRoute.value.name).toBe(
      member === 'student' ? 'home' : 'email-verification',
    )
    expect(thread).not.toHaveBeenCalled()
    expect(messages).not.toHaveBeenCalled()
  },
)

const sent = {
  id: '00000000-0000-4000-8000-000000000003',
  mine: true,
  content: 'Bonjour',
  createdAt: '2026-01-02T12:00:00.000Z',
  deletedAt: null,
  readAt: '2026-01-03T12:01:00.000Z',
}

async function readBubbles(last: Record<string, unknown> = {}) {
  const { view, messages } = await browse('verified')
  messages.mockResolvedValueOnce(
    Response.json({
      items: [
        sent,
        { ...sent, id: '00000000-0000-4000-8000-000000000004', mine: false, content: 'Bonjour !' },
        {
          ...sent,
          id: '00000000-0000-4000-8000-000000000005',
          createdAt: '2026-01-03T12:00:00.000Z',
          content: 'Merci',
          ...last,
        },
      ],
      nextCursor: null,
    }),
  )
  const button = await showContact()
  button.click()
  await vi.waitFor(() => expect(view.findAll('ol li')).toHaveLength(3))
  return view
}

it('reveals all times on a rightward swipe or date press, with one date per day', async () => {
  const view = await readBubbles()
  const list = view.get('ol')
  expect(action('Dates et heures')).toBeUndefined()
  const date = list.get('button').element as HTMLButtonElement
  expect(list.text()).not.toMatch(/Léa|Vous|·/)
  expect(list.findAll('time.sr-only')).toHaveLength(3)
  expect(list.text()).toContain('Message reçu')
  expect(date.getAttribute('aria-pressed')).toBe('false')
  async function swipe(from: number, to: number, y = 5) {
    await list.trigger('touchstart', { touches: [{ clientX: from, clientY: 100, identifier: 1 }] })
    await list.trigger('touchend', {
      changedTouches: [{ clientX: to, clientY: 100 + y, identifier: 1 }],
    })
  }
  await swipe(45, 105, 135)
  await swipe(4, 110)
  await swipe(50, 65)
  expect(date.getAttribute('aria-pressed')).toBe('false')
  await swipe(40, 190)
  expect(list.findAll('time:not(.sr-only)')).toHaveLength(3)
  expect(list.findAll('li > button')).toHaveLength(2)
  expect(date.getAttribute('aria-pressed')).toBe('true')
  await swipe(180, 50)
  expect(list.findAll('time.sr-only')).toHaveLength(3)
  date.click()
  await flushPromises()
  expect(list.findAll('time:not(.sr-only)')).toHaveLength(3)
  expect(view.text().match(/Lu le /g)).toHaveLength(1)
  expect(view.text()).toContain('Lu le 3 janvier 2026 à')
})

it.each([
  { mine: false },
  { readAt: undefined },
  { readAt: null },
  { readAt: 'invalid' },
  { readAt: '2026-01-01T10:00:00.000Z' },
  { deletedAt: '2026-01-03T12:01:30.000Z' },
])('never infers a receipt from an earlier message (%j)', async (last) => {
  const view = await readBubbles(last)
  expect(view.text()).not.toContain('Lu le ')
})
