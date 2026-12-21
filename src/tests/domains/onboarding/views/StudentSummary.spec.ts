import { createPinia } from 'pinia'
import { createMemoryHistory, RouterView } from 'vue-router'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { sessionDestination } from '@/domains/auth/accountRole'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { createAppRouter } from '@/router'
import { ApiError } from '@/shared/api/apiClient'

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
})

const service = { id: 'hors-cesu-assistance', label: 'Dépannage', domainId: 'help' }
const education = {
  id: 'edu',
  source: 'MANUAL',
  title: 'Master informatique',
  school: 'Grenoble INP',
  startDate: '2021-09-01',
  endDate: null,
  level: null,
  studyFieldId: null,
  catalogCampusId: null,
  catalogOfferId: null,
}
const tomorrow = Date.now() + 86_400_000
const slot = {
  id: 'slot',
  startsAt: new Date(tomorrow).toISOString(),
  endsAt: new Date(tomorrow + 3 * 3_600_000).toISOString(),
}
const dates = { validFrom: null, validUntil: null, reminderOn: null, renewalDeadline: null }
const responses = {
  '/api/user-profiles/me': { city: 'Grenoble (38)' },
  '/api/student-profiles/me': { description: 'Étudiante', travelRadiusKm: 10, status: 'DRAFT' },
  '/api/student-educations/me': [education],
  '/api/student-verifications/me': {
    currentStatus: 'PENDING',
    coverage: { ...dates, validityStatus: null, allowsPublicProfile: false },
    history: [
      {
        ...dates,
        id: 'proof',
        status: 'PENDING',
        scanStatus: 'CLEAN',
        rejectionReason: null,
        educationId: 'edu',
        replacedOn: null,
        createdAt: '2026-12-01T00:00:00Z',
        reviewedAt: null,
      },
    ],
  },
  '/api/student-service-selection/me': {
    revision: 'current',
    domainId: 'help',
    domains: [{ id: 'help', label: 'Informatique' }],
    eligible: [service],
    selected: [service],
  },
  '/api/student-availabilities/me': [slot],
  '/api/student-service-prices/me': [
    {
      ...service,
      domainLabel: 'Informatique',
      eligible: true,
      priceCents: 1850,
      pricingType: 'HOURLY',
      guides: [
        {
          pricingType: 'HOURLY',
          baseCents: 1800,
          minCents: 1200,
          maxCents: 3500,
          area: null,
          qualification: null,
          details: null,
        },
      ],
    },
  ],
}

async function setup(
  overrides: Record<string, unknown> = {},
  role = AccountRoleEnum.Student,
  entry = 'student-summary',
) {
  const pinia = createPinia()
  const auth = useAuthStore(pinia)
  auth.user = { id: 'owner', roles: [role], email: null, emailVerified: true }
  vi.spyOn(auth, 'restore').mockResolvedValue()
  const data: Record<string, unknown> = { ...responses, ...overrides }
  const request = vi.spyOn(auth, 'authenticatedFetch').mockImplementation(async (path, options) => {
    if (options?.method === 'PATCH' && path === '/api/student-profiles/me') {
      data[path] = JSON.parse(String(options.body))
    }
    const result = data[path.split('?')[0]!]
    if (result instanceof Error) throw result
    if (!result) throw new Error('Unexpected request ' + path)
    return Response.json(result)
  })
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push(entry === 'account' ? sessionDestination(role) : { name: entry })
  const wrapper = mount(RouterView, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  function action(label: string) {
    return wrapper.findAll('button').find((button) => button.text() === label)!
  }
  return { wrapper, router, request, data, action }
}

it('resumes at the first missing step after retrying a failed read', async () => {
  const { wrapper, router, action, data } = await setup(
    {
      '/api/student-educations/me': [],
      '/api/student-service-prices/me': new Error('offline'),
    },
    AccountRoleEnum.Student,
    'student-resume',
  )
  expect(wrapper.text()).not.toContain('Reprendre')
  data['/api/student-service-prices/me'] = []
  await action('Réessayer').trigger('click')
  await flushPromises()
  expect(wrapper.get('h1').text()).toBe('Reprendre votre inscription')
  expect(wrapper.text()).toContain('étape 2 sur 6, Études')
  await action('Reprendre').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-studies'))
})

it.each([
  [null, 'Études'],
  ['deleted', 'Études'],
  ['edu', 'Justificatif'],
])(
  'requires a confirmed education for multiple courses with remembered ID %s',
  async (id, label) => {
    if (id) sessionStorage.setItem('epolia:active-education:["owner",false]', id)
    const { wrapper } = await setup(
      {
        '/api/student-educations/me': [education, { ...education, id: 'another' }],
        '/api/student-verifications/me': {
          ...responses['/api/student-verifications/me'],
          currentStatus: null,
          history: [],
        },
      },
      AccountRoleEnum.Student,
      'student-resume',
    )
    expect(wrapper.text()).toContain(', ' + label + '.')
  },
)

it('resumes at identity when a legacy city is not a municipality', async () => {
  const { wrapper } = await setup(
    {
      '/api/student-profiles/me': {
        ...responses['/api/student-profiles/me'],
        missing: ['citySelection'],
      },
      '/api/user-profiles/me': { city: 'ancienne saisie' },
    },
    AccountRoleEnum.Student,
    'student-resume',
  )
  expect(wrapper.text()).toContain('étape 1 sur 6, Identité')
})

const pastAvailability = {
  '/api/student-profiles/me': {
    ...responses['/api/student-profiles/me'],
    hasPastAvailability: true,
    missing: ['verification'],
  },
  '/api/student-availabilities/me': [],
}

it.each([
  ['past', pastAvailability],
  ['upcoming', {}],
] as const)(
  'opens the dashboard on sign-in with a %s slot and pending verification',
  async (_label, data) => {
    const { router, wrapper } = await setup(data, AccountRoleEnum.Student, 'account')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-dashboard'))
    expect(wrapper.text()).not.toContain('Reprendre votre inscription')
  },
)

it('keeps the first slot mandatory during onboarding even if a past slot exists', async () => {
  const { action } = await setup(pastAvailability)
  expect(action('Terminer mon inscription').attributes('disabled')).toBeDefined()
})

it.each([
  ['a first slot', { '/api/student-availabilities/me': [] }],
  ['saved prices', { ...pastAvailability, '/api/student-service-prices/me': [] }],
] as const)('resumes at step five when missing %s', async (_label, data) => {
  const { wrapper } = await setup(data, AccountRoleEnum.Student, 'account')
  expect(wrapper.text()).toContain('étape 5 sur 6')
})

it('opens the private summary when every saved step is complete', async () => {
  const { wrapper, router, request } = await setup({}, AccountRoleEnum.Student, 'student-resume')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-summary'))
  await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Vérifiez votre profil'))
  expect(
    request.mock.calls.every(([, options]) => !options?.method || options.method === 'GET'),
  ).toBe(true)
})

it('reads each saved step once and leaves the draft unpublished', async () => {
  const { wrapper, router, request, action } = await setup()
  expect(wrapper.get('h1').text()).toBe('Vérifiez votre profil')
  expect(wrapper.text()).toContain('Grenoble (38), se déplace jusqu’à 10\u00a0km')
  expect(wrapper.text()).toContain('Master informatique, Grenoble INP')
  expect(wrapper.text()).toContain('Envoyé')
  expect(wrapper.text()).not.toContain('Vérification en cours')
  expect(wrapper.text()).toContain('Domaine Informatique, 1 prestation')
  expect(wrapper.text()).toMatch(/Dépannage 18,50\s€\/h, 1 semaine renseignée/)
  expect(wrapper.find('[type="checkbox"]').exists()).toBe(false)
  expect(request).toHaveBeenCalledTimes(7)
  expect(action('Terminer mon inscription').attributes('disabled')).toBeUndefined()
  await action('Terminer mon inscription').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-dashboard'))
  expect(
    request.mock.calls.every(([, options]) => !options?.method || options.method === 'GET'),
  ).toBe(true)
})

it('asks for a slot in the next four weeks before finishing', async () => {
  const later = Date.now() + 40 * 86_400_000
  const { wrapper, action } = await setup({
    '/api/student-availabilities/me': [
      {
        id: 'later',
        startsAt: new Date(later).toISOString(),
        endsAt: new Date(later + 3_600_000).toISOString(),
      },
    ],
  })
  const pricing = wrapper.get('[data-summary-step="pricing"]').element.closest('li')!
  expect(pricing.textContent).toMatch(/Dépannage 18,50\s€\/h/)
  expect(pricing.textContent).not.toContain('semaine')
  expect(pricing.textContent).toContain('À compléter')
  expect(action('Terminer mon inscription').attributes('disabled')).toBeDefined()
})

it('offers one accessible edit link per step and reloads the updated radius on return', async () => {
  const { wrapper, router, action } = await setup()
  const links = wrapper.findAll('a[aria-label^="Modifier "]')
  expect(links.map((link) => link.attributes('href'))).toEqual(
    ['identity', 'studies', 'verification', 'services', 'pricing'].map(
      (step) => '/compte/parcours-etudiant/' + step + '?returnTo=summary',
    ),
  )
  await links[0]!.trigger('click')
  await vi.waitFor(() => expect(wrapper.find('input[value="15"]').exists()).toBe(true))
  expect(wrapper.get('header a').attributes('href')).toBe('/compte/parcours-etudiant/summary')
  await wrapper.get('input[value="15"]').setValue()
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(wrapper.text()).toContain('se déplace jusqu’à 15\u00a0km'))
  expect(router.currentRoute.value.name).toBe('student-summary')
  expect(document.activeElement).toBe(wrapper.get('a[aria-label="Modifier Identité"]').element)
  expect(action('Terminer mon inscription').attributes('disabled')).toBeUndefined()
})

it.each(['browser', 'header'])(
  'returns from an edit via the %s without skipping or duplicating the summary',
  async (method) => {
    const { wrapper, router } = await setup()
    await router.push({ name: 'student-identity' })
    await router.push({ name: 'student-summary' })
    await flushPromises()
    const edit = 'a[aria-label="Modifier Justificatif"]'
    await wrapper.get(edit).trigger('click')
    await vi.waitFor(() =>
      expect(wrapper.get('header a').attributes('aria-label')).toBe('Retour au récapitulatif'),
    )
    if (method === 'browser') router.back()
    else await wrapper.get('header a').trigger('click')
    await vi.waitFor(() => expect(document.activeElement).toBe(wrapper.get(edit).element))
    router.back()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-identity'))
  },
)

it('returns from a direct edit link even without a previous summary entry', async () => {
  const { wrapper, router } = await setup({}, AccountRoleEnum.Student, 'student-dashboard')
  await router.push({ name: 'student-verification', query: { returnTo: 'summary' } })
  await flushPromises()
  await wrapper.get('header a').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-summary'))
})

it('allows leaving an incomplete draft, including before profile creation', async () => {
  const missing = new ApiError(404, 'Missing draft', 'STUDENT_PROFILE_NOT_FOUND')
  const { wrapper, router, action } = await setup({
    '/api/student-profiles/me': missing,
    '/api/student-educations/me': missing,
    '/api/student-verifications/me': missing,
    '/api/student-service-selection/me': missing,
    '/api/student-service-prices/me': missing,
  })
  expect(
    wrapper
      .get('ul')
      .text()
      .match(/À compléter/g),
  ).toHaveLength(5)
  expect(action('Terminer mon inscription').attributes('disabled')).toBeDefined()
  await action('Enregistrer et finir plus tard').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-dashboard'))
})

it('keeps verification decisions on the dashboard', async () => {
  const current = responses['/api/student-verifications/me']
  const { wrapper } = await setup({
    '/api/student-verifications/me': {
      ...current,
      currentStatus: 'REJECTED',
      history: [{ ...current.history[0], status: 'REJECTED', rejectionReason: 'Private reason' }],
    },
  })
  expect(wrapper.text()).toContain('Envoyé')
  expect(wrapper.text()).not.toMatch(/Private reason|Refusé|REJECTED/)
})

it('distinguishes an unavailable API from incomplete data and retries', async () => {
  const { wrapper, action, data } = await setup({
    '/api/student-service-prices/me': new Error('offline'),
  })
  expect(wrapper.find('ul').exists()).toBe(false)
  data['/api/student-service-prices/me'] = []
  await action('Réessayer').trigger('click')
  await flushPromises()
  expect(wrapper.get('ul').text()).toContain('À compléter')
  expect(action('Terminer mon inscription').attributes('disabled')).toBeDefined()
})

it('does not expose the private summary to a customer-only account', async () => {
  const { wrapper, router, request } = await setup({}, AccountRoleEnum.Customer)
  expect(router.currentRoute.value.name).toBe('home')
  expect(wrapper.text()).not.toContain('Vérifiez votre profil')
  expect(request).not.toHaveBeenCalled()
})
