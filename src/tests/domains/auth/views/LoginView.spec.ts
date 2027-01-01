import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, type LocationQueryRaw } from 'vue-router'
import App from '@/App.vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { firstStudentStepDestination, studentSteps } from '@/domains/onboarding/studentSteps'
import { createAppRouter } from '@/router'
import { deferred } from '@/tests/deferred'

const email = 'personne@example.test'
const password = ' exemple '

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

function newStudentResponse(path: string) {
  if (path === '/api/student-profiles') return Response.json({ items: [], nextCursor: null })
  if (path === '/api/user-profiles/me') return Response.json({ city: null })
  if (path.startsWith('/api/student-'))
    return Response.json({ code: 'STUDENT_PROFILE_NOT_FOUND' }, { status: 404 })
  throw new Error('Unexpected request: ' + path)
}

async function openLogin(entry = 'login', query?: LocationQueryRaw) {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push({ name: entry, query })
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await flushPromises()
  const input = (name: string) => wrapper.get<HTMLInputElement>(`input[name="${name}"]`)
  const submit = () => wrapper.get('form').trigger('submit')
  async function fillForm() {
    await input('email').setValue(email)
    await input('password').setValue(password)
  }
  return { auth: useAuthStore(pinia), wrapper, router, input, submit, fillForm }
}

it.each([
  [AccountRoleEnum.Customer, true],
  [AccountRoleEnum.Student, true],
  [AccountRoleEnum.Student, false],
] as const)(
  'uses the role returned by the API and submits only once (%s, verified: %s)',
  async (role, emailVerified) => {
    const reply = deferred<Response>()
    const user = { id: 'demo', email, emailVerified, roles: [role], status: 'ACTIVE' }
    const request = vi.fn<typeof fetch>(async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/auth/login') return reply.promise
      if (path === '/api/auth/me') return Response.json(user)
      return newStudentResponse(path)
    })
    vi.stubGlobal('fetch', request)
    const { auth, wrapper, router, submit, fillForm } = await openLogin()
    await fillForm()
    await submit()
    await submit()
    expect(request).toHaveBeenCalledTimes(1)
    const [url, options] = request.mock.calls[0]!
    expect(new URL(String(url)).pathname).toBe('/api/auth/login')
    expect(JSON.parse(String(options?.body))).toEqual({ email, password })
    expect(wrapper.get('button[type="submit"]').attributes('aria-busy')).toBe('true')

    reply.resolve(
      Response.json({
        user,
        accessToken: 'test-token',
      }),
    )
    const student = role === AccountRoleEnum.Student
    const destination = !emailVerified
      ? 'email-verification'
      : student
        ? firstStudentStepDestination().name
        : 'home'
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe(destination))
    await vi.waitFor(() =>
      expect(wrapper.get(destination === 'home' ? '#student-directory-title' : 'h1').text()).toBe(
        !emailVerified ? 'Vérification' : student ? studentSteps[0].title : 'Liste des étudiants',
      ),
    )
    expect(auth.user?.roles).toEqual([role])
    expect(request.mock.calls.map(([url]) => new URL(String(url)).pathname)).not.toContain(
      '/api/student-verifications/prepare',
    )
  },
)

it('shows both field errors and focuses the first field', async () => {
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', request)
  const { input, submit } = await openLogin()
  await submit()
  expect(input('email').attributes('aria-invalid')).toBe('true')
  expect(input('password').attributes('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(input('email').element)
  expect(request).not.toHaveBeenCalled()
})

it('shows and hides the password without clearing it or submitting', async () => {
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', request)
  const { input, wrapper, fillForm } = await openLogin()
  await fillForm()
  const toggle = () => wrapper.get('form button[aria-label$="Mot de passe"]')
  await toggle().trigger('click')
  expect(input('password').attributes('type')).toBe('text')
  expect(input('password').element.value).toBe(password)
  await toggle().trigger('click')
  expect(input('password').attributes('type')).toBe('password')
  expect(request).not.toHaveBeenCalled()
})

it.each([
  [401, 'Connexion impossible. Vérifiez vos identifiants, puis réessayez.'],
  [403, 'Connexion impossible. Vérifiez vos identifiants, puis réessayez.'],
  [429, 'Veuillez patienter avant de réessayer.'],
  [null, 'Vérifiez votre connexion Internet, puis réessayez.'],
])('keeps the form available after a failed login (%s)', async (status, message) => {
  const request = vi.fn<typeof fetch>()
  if (status === null) request.mockRejectedValue(new TypeError('Network offline'))
  else request.mockResolvedValue(Response.json({ message: 'private diagnostic' }, { status }))
  vi.stubGlobal('fetch', request)
  const { auth, wrapper, router, input, submit, fillForm } = await openLogin()
  await fillForm()
  await submit()
  await flushPromises()
  expect(wrapper.get('[role="alert"]').text()).toBe(message)
  expect(wrapper.text()).not.toContain('private diagnostic')
  expect(document.activeElement).toBe(wrapper.get('[role="alert"]').element)
  expect(wrapper.find('a[href^="/mot-de-passe-oublie"]').exists()).toBe(true)
  expect(router.currentRoute.value.name).toBe('login')
  expect(auth.isAuthenticated).toBe(false)
  expect(input('email').element.value).toBe(email)
  expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
})

it('preserves a departure requested while login is pending', async () => {
  const reply = deferred<Response>()
  const departure = deferred<void>()
  const guardStarted = deferred<void>()
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockReturnValue(reply.promise))
  const { auth, router, submit, fillForm } = await openLogin()
  router.beforeEach((to) => {
    if (to.name === 'choose-role') {
      guardStarted.resolve()
      return departure.promise
    }
  })

  await fillForm()
  await submit()
  const navigation = router.push({ name: 'choose-role' })
  await guardStarted.promise
  reply.resolve(
    Response.json({
      user: {
        id: 'demo',
        email,
        emailVerified: true,
        roles: [AccountRoleEnum.Customer],
        status: 'ACTIVE',
      },
      accessToken: 'test-token',
    }),
  )
  try {
    await flushPromises()
    expect(auth.isAuthenticated).toBe(true)
    expect(router.currentRoute.value.name).toBe('login')
  } finally {
    departure.resolve()
    await navigation
  }
  expect(router.currentRoute.value.name).toBe('choose-role')
})

it('hides the session retry action while showing a login error', async () => {
  sessionStorage.setItem('epolia.access-token', 'previous-token')
  const request = vi
    .fn<typeof fetch>()
    .mockRejectedValueOnce(new TypeError('Network offline'))
    .mockResolvedValueOnce(Response.json({}, { status: 401 }))
  vi.stubGlobal('fetch', request)
  const { auth, wrapper, submit, fillForm } = await openLogin()

  expect(auth.status).toBe('unavailable')
  expect(wrapper.findAll('button').some((button) => button.text() === 'Réessayer')).toBe(true)
  await fillForm()
  await submit()
  await flushPromises()

  expect(wrapper.get('[role="alert"]').text()).toBe(
    'Connexion impossible. Vérifiez vos identifiants, puis réessayez.',
  )
  expect(wrapper.findAll('button').some((button) => button.text() === 'Réessayer')).toBe(false)
  expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
})

it('opens the code screen after login when the address is not confirmed yet', async () => {
  const user = { id: 'demo', email, emailVerified: false, roles: [AccountRoleEnum.Customer] }
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url) =>
      new URL(String(url)).pathname === '/api/auth/login'
        ? Response.json({ user: { ...user, status: 'ACTIVE' }, accessToken: 'test-token' })
        : Response.json(user),
    ),
  )
  const { router, wrapper, submit, fillForm } = await openLogin()
  await fillForm()
  await submit()

  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('email-verification'))
  await flushPromises()
  expect(wrapper.text()).toContain('Saisissez le code à 6 chiffres envoyé à personne@example.test.')
})

it('returns a student to email verification when they explicitly opened that private link', async () => {
  const user = { id: 'demo', email, emailVerified: false, roles: [AccountRoleEnum.Student] }
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url) =>
      new URL(String(url)).pathname === '/api/auth/login'
        ? Response.json({ user: { ...user, status: 'ACTIVE' }, accessToken: 'test-token' })
        : Response.json(user),
    ),
  )
  const { router, fillForm, submit } = await openLogin('email-verification')
  expect(router.currentRoute.value.name).toBe('login')
  await fillForm()
  await submit()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('email-verification'))
})

it.each([
  ['student-pricing', undefined],
  ['student-services', { recommencer: '1' }],
] as const)('starts at the first step after signing in from %s', async (entry, query) => {
  const user = { id: 'demo', email, emailVerified: true, roles: [AccountRoleEnum.Student] }
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/auth/login') {
        return Response.json({ user: { ...user, status: 'ACTIVE' }, accessToken: 'test-token' })
      }
      return path === '/api/auth/me' ? Response.json(user) : newStudentResponse(path)
    }),
  )
  const { router, wrapper, fillForm, submit } = await openLogin(entry, query)
  expect(router.currentRoute.value.name).toBe('login')
  await fillForm()
  await submit()
  await vi.waitFor(() =>
    expect(router.currentRoute.value.name).toBe(firstStudentStepDestination().name),
  )
  expect(router.currentRoute.value.query).toEqual(query ?? {})
  expect(wrapper.get('h1').text()).toBe(studentSteps[0].title)
})
