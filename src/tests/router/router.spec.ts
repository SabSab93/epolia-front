import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { readAccessToken, writeAccessToken } from '@/domains/auth/stores/sessionStorage'
import { studentSteps } from '@/domains/onboarding/studentSteps'
import { createAppRouter } from '@/router'
import { deferred } from '@/tests/deferred'

vi.mock('@/domains/auth/stores/sessionStorage', () => ({
  readAccessToken: vi.fn(),
  writeAccessToken: vi.fn(),
}))

vi.mock('@/domains/profile/api/studentDirectoryApi', async (original) => ({
  ...(await original<typeof import('@/domains/profile/api/studentDirectoryApi')>()),
  loadStudentPage: async () => ({ items: [], nextCursor: null }),
}))

enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(readAccessToken).mockResolvedValue(null)
  vi.mocked(writeAccessToken).mockResolvedValue()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

function setup() {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  router.addRoute({
    path: '/prive',
    component: { template: '<RouterView />' },
    meta: { requiresAuth: true },
    children: [{ path: '', component: { template: '<p>Données privées</p>' } }],
  })
  return { pinia, router, auth: useAuthStore(pinia) }
}

describe('private routes', () => {
  it.each([
    ['student-dashboard', false, false],
    ['student-dashboard', true, true],
    ['student-profile', false, true],
    ['student-profile', true, false],
  ] as const)(
    'shows the customer action and only offers replay in development on %s (dual %s, dev %s)',
    async (name, dual, dev) => {
      vi.stubEnv('DEV', dev)
      const label = dual ? 'Passer au profil particulier' : 'M’inscrire comme particulier'
      const href = dual ? '/?profile=CUSTOMER' : '/compte/inscription/CUSTOMER'
      const { pinia, router, auth } = setup()
      auth.user = {
        id: 'student-menu',
        email: null,
        emailVerified: true,
        roles: dual
          ? [AccountRoleEnum.Student, AccountRoleEnum.Customer]
          : [AccountRoleEnum.Student],
      }
      vi.spyOn(auth, 'restore').mockResolvedValue()
      vi.spyOn(auth, 'authenticatedFetch').mockRejectedValue(new Error('Offline'))
      await router.push({ name })
      const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
      const trigger = 'header button[aria-label="Options du compte"]'
      await vi.waitFor(() => expect(wrapper.find(trigger).exists()).toBe(true))
      await wrapper.get(trigger).trigger('click')
      const menu = document.body.querySelector('[role="dialog"][aria-label="Options du compte"]')!
      const links = Array.from(menu.querySelectorAll('a'))
      const expected = [[label, href]]
      if (dev)
        expected.push([
          'Refaire le parcours (dev)',
          '/compte/parcours-etudiant/identity?recommencer=1',
        ])
      expect(links.map((link) => [link.textContent?.trim(), link.getAttribute('href')])).toEqual(
        expected,
      )
      for (const link of links) expect(link.classList.contains('no-underline!')).toBe(true)
      expect(wrapper.text()).toContain('Se déconnecter')
    },
  )

  it('discards the previous dashboard when the account or student role changes', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    const user = {
      id: 'first',
      email: 'student@example.test',
      emailVerified: true,
      roles: [AccountRoleEnum.Student],
    }
    let firstName = 'Camille'
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (url) => {
        const path = new URL(String(url)).pathname
        if (path === '/api/user-profiles/me')
          return Response.json({
            userId: auth.user?.id,
            firstName,
            lastName: 'Laurent',
            city: 'Grenoble',
          })
        if (path === '/api/student-educations/me' || path === '/api/student-service-prices/me')
          return Response.json([])
        if (path === '/api/student-service-selection/me')
          return Response.json({
            revision: '0',
            domainId: null,
            domains: [],
            eligible: [],
            selected: [],
          })
        if (path === '/api/student-profiles/me')
          return Response.json({
            status: 'DRAFT',
            missing: [],
            publicationPreview: {
              firstName,
              lastNameInitial: 'L',
              city: 'Grenoble',
              travelRadiusKm: 10,
            },
          })
        if (path === '/api/student-verifications/me')
          return Response.json({ code: 'STUDENT_PROFILE_NOT_FOUND' }, { status: 404 })
        return Response.json(user)
      }),
    )
    const { auth, router, pinia } = setup()
    await router.push({ name: 'student-dashboard' })
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Bonjour Camille'))
    expect(wrapper.findAll('nav .destination').map((item) => item.text())).toEqual([
      'Missions',
      'Dashboard',
      'Messages',
    ])
    expect(wrapper.get('nav [aria-current="page"]').text()).toBe('Dashboard')
    expect(wrapper.find('a[href="/compte/profil-etudiant"]').exists()).toBe(false)
    expect(wrapper.get('a[href="/compte/parcours-etudiant/reprendre"]').text()).toBe(
      'Reprendre votre inscription',
    )
    expect(wrapper.get('a[href="/compte/parcours-etudiant/summary"]').text()).toBe(
      'Voir le récapitulatif',
    )
    await router.push('/compte/profil-etudiant')
    await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Mon profil'))
    expect(wrapper.findAll('nav .destination').map((item) => item.text())).toEqual([
      'Missions',
      'Dashboard',
      'Messages',
    ])
    expect(wrapper.get('nav a').attributes('href')).toBe('/compte/tableau-de-bord')
    expect(wrapper.text()).toContain('Camille L.')
    firstName = 'Anna'
    auth.user = { ...user, id: 'second' }
    await vi.waitFor(() => expect(wrapper.text()).toContain('Anna L.'))
    expect(wrapper.text()).not.toContain('Camille L.')
    auth.user = { ...user, id: 'second', roles: [AccountRoleEnum.Customer] }
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
    expect(wrapper.text()).not.toContain('Anna L.')
  })

  it.each(['student-dashboard', 'student-profile', 'student-availabilities'])(
    'returns from availability to the right section when opened via %s',
    async (start) => {
      const { auth, router, pinia } = setup()
      auth.user = {
        id: 'student',
        roles: [AccountRoleEnum.Student],
        email: null,
        emailVerified: true,
      }
      vi.spyOn(auth, 'restore').mockResolvedValue()
      vi.spyOn(auth, 'authenticatedFetch').mockImplementation(async (path) => {
        if (path.startsWith('/api/student-availabilities/me')) return Response.json([])
        throw new Error('Other dashboard data unavailable')
      })
      const fromProfile = start === 'student-profile'
      await router.push({ name: start })
      const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
      if (start !== 'student-availabilities') {
        const link = wrapper.get('a[href^="/compte/disponibilites"]')
        expect(link.text()).toContain('Mes disponibilités')
        await link.trigger('click')
      }
      await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Mes disponibilités'))
      expect(wrapper.find('[aria-current="step"]').exists()).toBe(false)
      expect(wrapper.find('input[id^="price-"]').exists()).toBe(false)
      const back = wrapper.get('header button')
      expect(back.get('img').attributes('alt')).toBe('')
      expect(back.text()).toBe(fromProfile ? 'Retour à mon profil' : 'Retour au tableau de bord')
      await back.trigger('click')
      await vi.waitFor(() =>
        expect(router.currentRoute.value.name).toBe(
          fromProfile ? 'student-profile' : 'student-dashboard',
        ),
      )
      expect(document.activeElement).toBe(wrapper.get('h1').element)
    },
  )

  it('edits prices from the profile without loading the calendar or starting onboarding', async () => {
    const { auth, router, pinia } = setup()
    auth.user = {
      id: 'student',
      roles: [AccountRoleEnum.Student],
      email: null,
      emailVerified: true,
    }
    vi.spyOn(auth, 'restore').mockResolvedValue()
    const request = vi
      .spyOn(auth, 'authenticatedFetch')
      .mockImplementation(async (path, options) => {
        if (path !== '/api/student-service-prices/me') throw new Error('Other data unavailable')
        return Response.json([
          {
            id: 'photo',
            label: 'Photo',
            domainId: 'art',
            domainLabel: 'Art',
            eligible: true,
            pricingType: 'HOURLY',
            priceCents: options?.method === 'PUT' ? 2800 : 2700,
            guides: [
              {
                pricingType: 'HOURLY',
                baseCents: 2700,
                minCents: 2600,
                maxCents: 2900,
                area: null,
                qualification: null,
                details: null,
              },
            ],
          },
        ])
      })
    await router.push({ name: 'student-edit-pricing', query: { from: 'profile' } })
    const wrapper = mount(App, { global: { plugins: [pinia, router] } })
    await vi.waitFor(() => expect(wrapper.get('#price-photo')).toBeTruthy())
    expect(wrapper.get('h1').text()).toBe('Tarifs')
    expect(wrapper.text()).not.toContain('disponibilités')
    expect(wrapper.find('[aria-current="step"]').exists()).toBe(false)
    await wrapper.get('#price-photo').setValue('28')
    expect(request).toHaveBeenCalledTimes(1)
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-profile'))
    expect(request).toHaveBeenCalledWith(
      '/api/student-service-prices/me',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          prices: [{ id: 'photo', pricingType: 'HOURLY', priceCents: 2800 }],
        }),
      }),
    )
    expect(
      request.mock.calls.some(([path]) => path.startsWith('/api/student-availabilities')),
    ).toBe(false)
  })

  it('blocks customer access before requesting any calendar data', async () => {
    const { auth, router } = setup()
    auth.user = {
      id: 'customer',
      roles: [AccountRoleEnum.Customer],
      email: null,
      emailVerified: true,
    }
    vi.spyOn(auth, 'restore').mockResolvedValue()
    const request = vi.spyOn(auth, 'authenticatedFetch')
    await router.push('/compte/disponibilites')
    expect(router.currentRoute.value.name).toBe('home')
    expect(request).not.toHaveBeenCalled()
  })

  it('keeps a customer-only account out of the studies form', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          Response.json({
            id: 'customer',
            email: 'customer@example.test',
            emailVerified: true,
            roles: [AccountRoleEnum.Customer],
          }),
        ),
      ),
    )
    const { router } = setup()
    await router.push('/compte/etudes')
    expect(router.currentRoute.value.name).toBe('home')
  })
  it('redirects a visitor without a session to login', async () => {
    const { router } = setup()
    await router.push('/prive')

    expect(router.currentRoute.value.name).toBe('login')
  })

  it('waits for server verification and rejects browser back after logout', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    const fetchReply = deferred<Response>()
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockReturnValue(fetchReply.promise))
    const { pinia, router, auth } = setup()
    await router.push('/')
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })

    const navigation = router.push('/prive')
    expect(wrapper.text()).not.toContain('Données privées')
    expect(wrapper.get('[role="status"]').text()).toContain('Vérification de la session')
    fetchReply.resolve(
      Response.json({
        id: 'user-id',
        email: null,
        emailVerified: true,
        roles: [AccountRoleEnum.Customer],
      }),
    )
    await navigation
    expect(wrapper.text()).not.toContain('Vérification de la session')
    expect(wrapper.text()).toContain('Données privées')

    await router.push('/')
    expect(wrapper.text()).not.toContain('Se déconnecter')
    await auth.logout()
    expect(auth.isAuthenticated).toBe(false)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Se connecter'))

    router.back()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
    expect(wrapper.text()).not.toContain('Données privées')
  })

  it('keeps the homepage visible during restoration and retries a network error in place', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    const verification = deferred<Response>()
    const retry = deferred<Response>()
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockReturnValueOnce(verification.promise)
        .mockReturnValueOnce(retry.promise),
    )
    const { pinia, router } = setup()
    await router.push('/')
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })

    expect(wrapper.get('h1').text()).toContain('Trouvez un')
    expect(wrapper.text()).toContain('Vérification de la session')
    expect(wrapper.findAll('button:not([aria-pressed])').map((button) => button.text())).toEqual([
      'Rechercher',
      'Carte',
    ])
    expect(wrapper.findAll('button[aria-pressed="false"]')).toHaveLength(5)
    verification.resolve(new Response(null, { status: 503 }))
    await vi.waitFor(() => expect(wrapper.get('button').text()).toBe('Réessayer'))

    await wrapper.get('button').trigger('click')
    expect(wrapper.get('button').attributes('aria-busy')).toBe('true')
    retry.resolve(
      Response.json({
        id: 'user-id',
        email: null,
        emailVerified: true,
        roles: [AccountRoleEnum.Customer],
      }),
    )
    await vi.waitFor(() =>
      expect(wrapper.find('nav a[href="/compte/particulier"]').exists()).toBe(true),
    )
    expect(router.currentRoute.value.name).toBe('home')
    await vi.waitFor(() => expect(document.activeElement).toBe(wrapper.get('main').element))
  })

  it.each([false, true])(
    'resumes the private destination only if still on login (left: %s)',
    async (leftLogin) => {
      vi.mocked(readAccessToken).mockResolvedValue('stored-token')
      const retry = deferred<Response>()
      const serverUser = {
        id: 'user-id',
        email: null,
        emailVerified: true,
        roles: [AccountRoleEnum.Customer],
      }
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockRejectedValueOnce(new TypeError('Network offline'))
        .mockRejectedValueOnce(new TypeError('Network offline'))
        .mockReturnValueOnce(retry.promise)
        .mockImplementation(async () => Response.json(serverUser))
      vi.stubGlobal('fetch', fetchMock)
      const { pinia, router, auth } = setup()
      await router.push('/prive?onglet=profil#infos')
      const wrapper = mount(App, { global: { plugins: [pinia, router] } })
      await vi.waitFor(() => expect(auth.isRestoring).toBe(false))
      const retryButton = wrapper.findAll('button').find((button) => button.text() === 'Réessayer')!
      await retryButton.trigger('click')
      if (leftLogin) await router.push({ name: 'choose-role' })
      retry.resolve(Response.json(serverUser))

      if (leftLogin) {
        await flushPromises()
        expect(auth.isAuthenticated).toBe(true)
        expect(router.currentRoute.value.name).toBe('choose-role')
      } else {
        await vi.waitFor(() =>
          expect(router.currentRoute.value.fullPath).toBe('/prive?onglet=profil#infos'),
        )
        expect(wrapper.text()).toContain('Données privées')
      }
    },
  )

  it('keeps logout available and restores focus when token removal fails', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    vi.mocked(writeAccessToken).mockRejectedValueOnce(new Error('Storage unavailable'))
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          id: 'user-id',
          email: null,
          emailVerified: true,
          roles: [AccountRoleEnum.Customer],
        }),
      ),
    )
    const { pinia, router, auth } = setup()
    await router.push('/')
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
    await vi.waitFor(() => expect(auth.isAuthenticated).toBe(true))
    await auth.logout()
    await vi.waitFor(() =>
      expect(wrapper.text()).toContain(
        'Déconnexion non confirmée. Réessayez de vous déconnecter avant de laisser cet appareil sans surveillance.',
      ),
    )
    expect(wrapper.get('button').text()).toBe('Se déconnecter')
    expect(wrapper.text()).not.toContain('Vous êtes déconnecté.')
    await wrapper.get('button').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Vous êtes déconnecté.'))
    await vi.waitFor(() => expect(document.activeElement).toBe(wrapper.get('main').element))
  })

  it('removes a mounted private view on logout and redirects without retaining it', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          id: 'user-id',
          email: null,
          emailVerified: true,
          roles: [AccountRoleEnum.Customer],
        }),
      ),
    )
    const { pinia, router, auth } = setup()
    await router.push('/prive')
    const wrapper = mount(App, { global: { plugins: [pinia, router] } })
    expect(wrapper.text()).toContain('Données privées')

    await auth.logout()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
    expect(wrapper.text()).not.toContain('Données privées')
  })
})

describe('adding a role to the current account', () => {
  it.each([
    [AccountRoleEnum.Customer, AccountRoleEnum.Student, 'étudiant'],
    [AccountRoleEnum.Student, AccountRoleEnum.Customer, 'particulier'],
  ])('opens the role-specific registration for %s', async (currentRole, newRole, label) => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    const user = { id: 'user-id', email: null, emailVerified: true, roles: [currentRole] }
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/student-educations/me') return Response.json([])
      if (path === '/api/user-profiles/me')
        return Response.json({ userId: user.id, firstName: 'Camille', lastName: null })
      if (path === '/api/auth/roles') {
        user.roles = [currentRole, newRole]
        return Response.json({
          user: { ...user, status: 'ACTIVE' },
          accessToken: 'updated-token',
        })
      }
      return Response.json(user)
    })
    vi.stubGlobal('fetch', fetchMock)
    const { pinia, router, auth } = setup()
    await router.push('/')
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
    if (currentRole === AccountRoleEnum.Customer) {
      const link = 'nav a[href="/compte/particulier"]'
      await vi.waitFor(() => expect(wrapper.find(link).exists()).toBe(true))
      await wrapper.get(link).trigger('click')
      await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Mon compte'))
      expect(wrapper.text()).not.toContain('Passer au profil étudiant')
    } else {
      const dashboard = 'nav a[href="/compte/tableau-de-bord"]'
      await vi.waitFor(() => expect(wrapper.find(dashboard).exists()).toBe(true))
      await wrapper.get(dashboard).trigger('click')
      const trigger = 'header button[aria-label="Options du compte"]'
      await vi.waitFor(() => expect(wrapper.find(trigger).exists()).toBe(true))
      await wrapper.get(trigger).trigger('click')
      const menu = document.body.querySelector('[role="dialog"][aria-label="Options du compte"]')!
      expect(menu.textContent).not.toContain('Mon parcours étudiant')
      expect(menu.textContent).toContain('Refaire le parcours (dev)')
    }

    const action = Array.from(document.querySelectorAll('a')).find(
      (link) => link.textContent?.trim() === `M’inscrire comme ${label}`,
    )
    action!.click()

    await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe(`Inscription comme ${label}`))
    expect(wrapper.find('input').exists()).toBe(false)
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/auth/roles'))).toBe(
      false,
    )
    const submit = wrapper.get<HTMLButtonElement>('button[type="submit"]').element
    submit.focus()
    submit.click()

    await vi.waitFor(() =>
      expect(document.activeElement?.textContent).toBe(
        `Le rôle ${label} est actif sur votre compte.`,
      ),
    )
    expect(auth.user?.id).toBe(user.id)
    expect(auth.user?.roles).toEqual([currentRole, newRole])
    expect(writeAccessToken).toHaveBeenCalledWith('updated-token')
    const [, request] = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith('/api/auth/roles'),
    )!
    expect(request?.method).toBe('POST')
    expect(new Headers(request?.headers).get('Authorization')).toBe('Bearer stored-token')
    expect(JSON.parse(String(request?.body))).toEqual({ role: newRole })

    const onboarding = wrapper
      .findAll('button')
      .find((item) => item.text() === 'Compléter mon profil étudiant')
    if (newRole === AccountRoleEnum.Student) {
      await onboarding!.trigger('click')
      await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe(studentSteps[0].title))
    } else {
      expect(onboarding).toBeUndefined()
    }
  })

  it('resumes saved answers after one verification for both roles', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    const user = {
      id: 'dual-role',
      email: 'student@example.test',
      emailVerified: false,
      roles: [AccountRoleEnum.Student, AccountRoleEnum.Customer],
    }
    const education = {
      id: 'saved',
      source: 'MANUAL',
      school: 'École enregistrée',
      title: 'Formation enregistrée',
      level: null,
      startDate: '2025-09-01',
      endDate: null,
      catalogCampusId: null,
      catalogOfferId: null,
      studyFieldId: null,
    }
    const responses: Record<string, unknown> = {
      '/api/student-educations/me': [education],
      '/api/student-profiles/me': { description: null, travelRadiusKm: null },
      '/api/user-profiles/me': { city: null },
      '/api/student-service-prices/me': [],
      '/api/student-availabilities/me': [],
      '/api/student-service-selection/me': {
        revision: '0',
        domainId: null,
        domains: [],
        eligible: [],
        selected: [],
      },
    }
    const fetchMock = vi.fn<typeof fetch>(async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/auth/email-verification/verify') {
        user.emailVerified = true
        return Response.json({ emailVerified: true })
      }
      if (path === '/api/student-verifications/me')
        return Response.json({ code: 'STUDENT_PROFILE_NOT_FOUND' }, { status: 404 })
      return Response.json(responses[path] ?? user)
    })
    vi.stubGlobal('fetch', fetchMock)
    const { pinia, router } = setup()
    await router.push('/')
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
    const trigger = 'header button[aria-label="Options du compte"]'
    const verify = 'a[href="/compte/confirmer-e-mail"]'
    await vi.waitFor(() => expect(wrapper.find(verify).exists()).toBe(true))
    expect(wrapper.find('nav').exists()).toBe(false)
    expect(wrapper.find(trigger).exists()).toBe(false)

    async function openMenuLink(label: string) {
      await wrapper.get(trigger).trigger('click')
      const links = document.body.querySelectorAll<HTMLAnchorElement>(
        '[role="dialog"][aria-label="Options du compte"] a',
      )
      const link = Array.from(links).find((item) => item.textContent?.trim() === label)
      expect(link).toBeDefined()
      link!.click()
    }

    await wrapper.get(verify).trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('email-verification'))
    expect(
      fetchMock.mock.calls.every(([url]) => new URL(String(url)).pathname === '/api/auth/me'),
    ).toBe(true)
    await wrapper.get('input[name="code"]').setValue('482917')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Reprendre votre inscription'))
    expect(wrapper.text()).toContain('étape 1 sur 6, Identité')
    await wrapper.get('main button').trigger('click')
    await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe(studentSteps[0].title))
    expect(wrapper.find('nav.profile-navigation').exists()).toBe(false)
    await router.push('/compte/tableau-de-bord')
    await openMenuLink('Refaire le parcours (dev)')
    await vi.waitFor(() => expect(wrapper.find('form textarea').exists()).toBe(true))
    expect(router.currentRoute.value.name).toBe('student-' + studentSteps[0].id)
    expect(wrapper.get('textarea').element.value).toBe('')
    expect(wrapper.get('[aria-current="step"]').text()).not.toContain('Terminée')
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
  })

  it.each([
    '/compte/tableau-de-bord',
    '/compte/profil-etudiant',
    '/compte/justificatif',
    '/compte/justificatif/depot',
    '/compte/modifier/identity',
    '/compte/modifier/studies',
    '/compte/modifier/services',
    '/compte/modifier/pricing',
    '/compte/disponibilites',
    '/compte/etudes',
    '/compte/parcours-etudiant/reprendre',
    '/compte/inscription/CUSTOMER',
    ...studentSteps.map((step) => '/compte/parcours-etudiant/' + step.id),
  ])('requires confirmation for an unverified session entering %s', async (path) => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    const user = {
      id: 'student',
      email: 'student@example.test',
      emailVerified: false,
      roles: [AccountRoleEnum.Student],
    }
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json(user))
    vi.stubGlobal('fetch', fetchMock)
    const { router } = setup()
    await router.push(path)
    expect(router.currentRoute.value.name).toBe('email-verification')
    expect(
      fetchMock.mock.calls.every(([url]) => new URL(String(url)).pathname === '/api/auth/me'),
    ).toBe(true)
  })

  it('returns to the intended private page after verification without activating a role', async () => {
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    const user = {
      id: 'customer',
      email: 'customer@example.test',
      emailVerified: false,
      roles: [AccountRoleEnum.Customer],
    }
    const fetchMock = vi.fn<typeof fetch>(async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/auth/email-verification/verify') {
        user.emailVerified = true
        return Response.json({ emailVerified: true })
      }
      return Response.json(user)
    })
    vi.stubGlobal('fetch', fetchMock)
    const { router, pinia } = setup()
    await router.push({ name: 'additional-role', params: { role: AccountRoleEnum.Student } })
    expect(router.currentRoute.value.name).toBe('email-verification')
    const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
    await flushPromises()
    await wrapper.get('input[name="code"]').setValue('482917')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('additional-role'))
    expect(router.currentRoute.value.params.role).toBe(AccountRoleEnum.Student)
    expect(
      fetchMock.mock.calls.some(([url]) => new URL(String(url)).pathname === '/api/auth/roles'),
    ).toBe(false)
  })

  it('protects a direct link to role registration', async () => {
    const { router } = setup()
    await router.push({ name: 'additional-role', params: { role: AccountRoleEnum.Student } })
    expect(router.currentRoute.value.name).toBe('login')
  })
})

it.each([true, false])(
  'uses the customer link after restore only if still open (stay: %s)',
  async (stay) => {
    const account = deferred<Response>()
    vi.mocked(readAccessToken).mockResolvedValue('stored-token')
    vi.stubGlobal(
      'fetch',
      vi.fn(() => account.promise),
    )
    const { pinia, router, auth } = setup()
    await router.push('/?profile=CUSTOMER')
    const wrapper = mount(App, { global: { plugins: [pinia, router] } })
    await flushPromises()
    expect(wrapper.text()).toContain('Liste des étudiants')
    expect(auth.activeProfile).toBeUndefined()
    if (!stay) await router.replace('/')
    account.resolve(
      Response.json({
        id: 'restored',
        email: null,
        emailVerified: true,
        roles: [AccountRoleEnum.Customer, AccountRoleEnum.Student],
      }),
    )
    await vi.waitFor(() =>
      expect(auth.activeProfile).toBe(stay ? AccountRoleEnum.Customer : AccountRoleEnum.Student),
    )
    expect(wrapper.text()).not.toMatch(/Profil particulier|Profil étudiant/)
    expect(wrapper.get('nav').text()).toContain(stay ? 'Explorer' : 'Dashboard')
    expect(wrapper.find('a[href="/compte/particulier"]').exists()).toBe(stay)
    await auth.logout()
  },
)
