import { createPinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { createAppRouter } from '@/router'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { deferred } from '@/tests/deferred'

const students = ['Alice', 'Basile'].map((firstName, index) => ({
  userId: '00000000-0000-4000-8000-00000000000' + index,
  publicIdentity: { firstName, lastNameInitial: 'S', city: 'Grenoble', travelRadiusKm: 5 },
  education: 'DN MADE mention graphisme',
  services: [{ id: 'hors-cesu-192', label: 'Cours', pricingType: 'HOURLY', priceCents: 1800 }],
}))
const session = vi.fn<typeof fetch>()
enableAutoUnmount(afterEach)
beforeEach(() => {
  session.mockReset()
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url, options) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/auth/me') return session(url, options)
      if (path === '/api/student-profiles')
        return Response.json({ items: students, nextCursor: null })
      const profile = students.find(
        (student) => path === '/api/users/' + student.userId + '/student-profile',
      )
      if (profile)
        return Response.json({ ...profile, status: 'VISIBLE', description: 'Présentation' })
      throw new Error('Unexpected request ' + path)
    }),
  )
})
afterEach(() => {
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

async function openHome() {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push('/')
  const view = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await vi.waitFor(() => expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2))
  return { view, router, pinia }
}

it('opens two different profiles from the home page and comes back without authenticating', async () => {
  const { view, router } = await openHome()
  for (const student of students) {
    await view.get('a[href="/etudiants/' + student.userId + '"]').trigger('click')
    await vi.waitFor(() =>
      expect(view.get('h1').text()).toContain(student.publicIdentity.firstName),
    )
    expect(view.text()).toContain('Présentation')
    expect(view.find('[role="dialog"]').exists()).toBe(false)
    await view.get('a[href="/"]').trigger('click')
    await vi.waitFor(() => expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2))
    expect(router.currentRoute.value.name).toBe('home')
  }
  expect(session).not.toHaveBeenCalled()
  expect(view.find('nav').exists()).toBe(false)
  expect(view.text()).not.toContain('S’inscrire')
  expect(view.text()).toContain('Devenir étudiant prestataire')
  expect(view.text()).toContain('Se connecter')
})

it('restores the selected quick search and focused result after a profile visit', async () => {
  const { view, router } = await openHome()
  await view.findAll('fieldset button').at(-1)!.trigger('click')
  const result = 'a[href^="/etudiants/"]'
  await vi.waitFor(() => expect(view.find(result).exists()).toBe(true))
  await view.get(result).trigger('click')
  await vi.waitFor(() => expect(view.get('h1').text()).toBe('Alice S.'))
  router.back()
  await vi.waitFor(() => expect(document.activeElement).toBe(view.get(result).element))
  expect(view.get(result).text()).toContain('DN MADE mention graphisme')
  expect(view.get('button[aria-pressed="true"]').text()).toBe('Décoration intérieure')
  expect(view.get<HTMLInputElement>('input[name="q"]').element.value).toBe('Décoration intérieure')
})

it.each([401, 503])(
  'keeps public profiles available throughout restoration and after HTTP %s',
  async (status) => {
    const response = deferred<Response>()
    sessionStorage.setItem('epolia.access-token', 'stored')
    session.mockReturnValueOnce(response.promise)
    const { view } = await openHome()
    expect(view.text()).toContain('Vérification de la session')
    response.resolve(new Response(null, { status }))
    await vi.waitFor(() =>
      expect(view.text()).toContain(
        status === 401 ? 'Se connecter' : 'Impossible de vérifier la session.',
      ),
    )
    expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2)
    expect(view.find('nav').exists()).toBe(false)
  },
)

it('keeps the student dashboard accessible on the list and public profile', async () => {
  sessionStorage.setItem('epolia.access-token', 'stored')
  session.mockResolvedValueOnce(
    Response.json({
      id: 'student',
      roles: ['STUDENT'],
      emailVerified: true,
      email: 'hidden@example.test',
    }),
  )
  const { view } = await openHome()
  expect(view.text()).not.toContain('hidden@example.test')
  expect(view.text()).not.toContain('Se déconnecter')
  expect(view.find('[aria-label="Options du compte"]').exists()).toBe(false)
  const dashboard = 'nav a[href="/compte/tableau-de-bord"]'
  expect(view.get(dashboard).text()).toBe('Dashboard')
  await view.get('a[href^="/etudiants/"]').trigger('click')
  await vi.waitFor(() => expect(view.get('h1').text()).toBe('Alice S.'))
  expect(view.get(dashboard).text()).toBe('Dashboard')
  expect(view.findAll('nav .destination').map((item) => item.text())).toEqual([
    'Missions',
    'Dashboard',
    'Messages',
  ])
})

it('connects verification to Explorer, account and back without reopening a verified code', async () => {
  sessionStorage.setItem('epolia.access-token', 'customer-token')
  const customer = {
    id: 'customer',
    email: 'qa@example.test',
    roles: ['CUSTOMER'],
    emailVerified: false,
  }
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  const publicFetch = globalThis.fetch
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url, options) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/auth/me') return Response.json(customer)
      if (path === '/api/auth/email-verification/verify') {
        customer.emailVerified = true
        return Response.json({ emailVerified: true })
      }
      if (path === '/api/user-profiles/me') {
        expect(customer.emailVerified).toBe(true)
        return Response.json({ userId: customer.id, firstName: 'Nina', lastName: 'Martin' })
      }
      return publicFetch(url, options)
    }),
  )
  await router.push('/')
  await router.push('/compte/confirmer-e-mail')
  const view = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  expect(view.find('nav[aria-label="Navigation principale"]').exists()).toBe(false)
  await view.get('input[name="code"]').setValue('482917')
  await view.get('form').trigger('submit')
  await vi.waitFor(() => expect(view.get('h1').text()).toContain('Trouvez un'))
  const account = 'nav a[href="/compte/particulier"]'
  expect(view.get('nav a[href="/"]').attributes('aria-current')).toBe('page')
  await view.get('fieldset button').trigger('click')
  await vi.waitFor(() => expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2))
  await view.get(account).trigger('click')
  await vi.waitFor(() => expect(view.text()).toContain('Nina Martin'))
  await view.get('nav a[href="/"]').trigger('click')
  await vi.waitFor(() => expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2))
  expect(view.text()).not.toContain('Nina Martin')
  expect(view.get<HTMLInputElement>('input[name="q"]').element.value).toBe('Photographie')
  expect(view.get('button[aria-pressed="true"]').text()).toBe('Photographie')
  expect(view.get(account).text()).toContain('Compte')
  router.back()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('customer-account'))
  router.back()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
  expect(view.find('input[name="code"]').exists()).toBe(false)
})

it.each([true, false])(
  'reveals account access only after a slow verified customer restoration (verified: %s)',
  async (verified) => {
    const response = deferred<Response>()
    sessionStorage.setItem('epolia.access-token', 'session')
    session.mockReturnValueOnce(response.promise)
    const { view } = await openHome()
    const account = 'nav a[href="/compte/particulier"]'
    expect(view.find(account).exists()).toBe(false)
    const input = view.get<HTMLInputElement>('input[name="q"]')
    await input.setValue('cours')
    await view.get('form[role="search"]').trigger('submit')
    await input.setValue('cours de')
    response.resolve(
      Response.json({ id: 'owner', roles: ['CUSTOMER'], email: null, emailVerified: verified }),
    )
    await vi.waitFor(() => expect(useAuthStore().isAuthenticated).toBe(true))
    if (verified) expect(view.text()).not.toContain('Se déconnecter')
    expect(view.find('[aria-label="Options du compte"]').exists()).toBe(false)
    await vi.waitFor(() => expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2))
    expect(view.find(account).exists()).toBe(verified)
    expect(input.element.value).toBe('cours de')
    const pages = vi
      .mocked(fetch)
      .mock.calls.map(([url]) => new URL(String(url)))
      .filter((url) => url.pathname === '/api/student-profiles')
    expect(pages.map((url) => url.searchParams.get('q'))).toEqual([null, 'cours'])
  },
)

it.each([
  { index: 0, withdrawn: false },
  { index: 1, withdrawn: false },
  { index: 1, withdrawn: true },
])(
  'refreshes visible pages and restores result $index on back (withdrawn: $withdrawn)',
  async ({ index, withdrawn }) => {
    const { view, router } = await openHome()
    const original = globalThis.fetch
    const cursors: (string | null)[] = []
    let returning = false
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (url, options) => {
        const target = new URL(String(url))
        if (target.pathname !== '/api/student-profiles') return original(url, options)
        expect(target.searchParams.get('q')).toBe('cours')
        const cursor = target.searchParams.get('cursor')
        cursors.push(cursor)
        if (!cursor)
          return Response.json({ items: [students[0]], nextCursor: returning ? 'fresh' : 'first' })
        return Response.json({
          items: returning && withdrawn ? [] : [students[1]],
          nextCursor: null,
        })
      }),
    )
    await view.get('input[name="q"]').setValue('cours')
    await view.get('form[role="search"]').trigger('submit')
    await vi.waitFor(() => expect(view.get('section > button').text()).toBe('Voir plus'))
    await view.get('section > button').trigger('click')
    const target = 'a[href="/etudiants/' + students[index]!.userId + '"]'
    await vi.waitFor(() => expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(2))
    for (const [i, row] of view.findAll('a[href^="/etudiants/"]').entries()) {
      vi.spyOn(row.element, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, i * 140, 320, 140),
      )
    }
    await view.get(target).trigger('click')
    await vi.waitFor(() =>
      expect(view.get('h1').text()).toBe(students[index]!.publicIdentity.firstName + ' S.'),
    )
    returning = true
    router.back()
    await vi.waitFor(() => expect(cursors).toEqual([null, 'first', null, 'fresh']))
    await vi.waitFor(() =>
      expect(view.findAll('a[href^="/etudiants/"]')).toHaveLength(withdrawn ? 1 : 2),
    )
    expect(view.get<HTMLInputElement>('input[name="q"]').element.value).toBe('cours')
    if (withdrawn) {
      expect(view.text()).not.toContain('Basile')
      expect(document.activeElement).toBe(view.get('main').element)
    } else expect(document.activeElement).toBe(view.get(target).element)
  },
)

it('brings the focused result back into view when the viewport becomes shorter', async () => {
  const { view } = await openHome()
  await view.get('a[href^="/etudiants/"]').trigger('click')
  await vi.waitFor(() => expect(view.get('h1').text()).toBe('Alice S.'))
  const bounds = vi
    .spyOn(HTMLAnchorElement.prototype, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(0, globalThis.innerHeight + 20, 320, 140))
  const scroll = vi.spyOn(HTMLAnchorElement.prototype, 'scrollIntoView')
  try {
    await view.get('a[href="/"]').trigger('click')
    await vi.waitFor(() => expect(scroll).toHaveBeenCalledWith({ block: 'nearest' }))
    expect(document.activeElement).toBe(view.get('a[href^="/etudiants/"]').element)
  } finally {
    scroll.mockRestore()
    bounds.mockRestore()
  }
})

it.each(['logout', 'switch'])(
  'does not carry a previous account search through %s',
  async (action) => {
    sessionStorage.setItem('epolia.access-token', 'session')
    session.mockResolvedValueOnce(
      Response.json({ id: 'owner', email: null, emailVerified: true, roles: ['CUSTOMER'] }),
    )
    const { view, pinia } = await openHome()
    await view.get('input[name="q"]').setValue('cours')
    await view.get('form[role="search"]').trigger('submit')
    await vi.waitFor(() => expect(view.find('a[href^="/etudiants/"]').exists()).toBe(true))
    await view.get('a[href^="/etudiants/"]').trigger('click')
    await vi.waitFor(() => expect(view.get('h1').text()).toBe('Alice S.'))
    const auth = useAuthStore(pinia)
    if (action === 'logout') await auth.logout()
    else auth.user = { ...auth.user!, id: 'other' }
    await view.get('a[href="/"]').trigger('click')
    await vi.waitFor(() =>
      expect(view.get<HTMLInputElement>('input[name="q"]').element.value).toBe(''),
    )
    expect(new URL(String(vi.mocked(fetch).mock.calls.at(-1)![0])).searchParams.has('q')).toBe(
      false,
    )
  },
)
