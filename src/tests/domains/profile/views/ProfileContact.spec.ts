import { createPinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { createAppRouter } from '@/router'

const studentId = '00000000-0000-4000-8000-000000000001'
const profilePath = '/etudiants/' + studentId
const detail = '/api/users/' + studentId + '/student-profile'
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

async function browse(member?: 'verified' | 'pending' | 'owner', verifiedLogin = true) {
  const user = {
    id: member === 'owner' ? studentId : 'member',
    email: 'qa@example.test',
    emailVerified: member !== 'pending',
    status: 'ACTIVE',
    roles: member === 'owner' ? ['STUDENT'] : ['CUSTOMER'],
  }
  if (member) sessionStorage.setItem('epolia.access-token', 'member-token')
  let withdrawn = false
  let expired = false
  const calls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url) => {
      const path = new URL(String(url)).pathname
      calls.push(path)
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
    await vi.waitFor(() => expect(dialog()).toBeTruthy())
    action(label).click()
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe(
        label === 'Se connecter' ? 'login' : 'choose-role',
      ),
    )
  }
  return {
    view,
    router,
    input,
    calls,
    authenticate,
    expire: () => {
      expired = true
    },
    withdraw: () => {
      withdrawn = true
    },
  }
}

it('opens a dismissible prompt only when the guest requests contact', async () => {
  const { calls, router } = await browse()
  expect(dialog()).toBeNull()
  const button = action('Contacter')
  button.focus()
  button.click()
  await vi.waitFor(() =>
    expect(dialog()?.textContent).toContain(
      'La messagerie sera bientôt disponible. Vous pouvez déjà vous inscrire ou vous connecter.',
    ),
  )
  dialog()!.querySelector<HTMLButtonElement>('[aria-label="Fermer"]')!.click()
  await vi.waitFor(() => expect(document.activeElement).toBe(button))
  expect(router.currentRoute.value.path).toBe(profilePath)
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
      expect(view.text()).toContain(
        gone ? 'Ce profil n’est plus disponible.' : 'Bientôt disponible',
      ),
    )
    expect(calls).toEqual([detail, '/api/auth/login', detail])
  },
)

it('preserves the requested profile through registration, verification and the return to public browsing', async () => {
  const { router, view, input, authenticate, calls } = await browse()
  await authenticate('S’inscrire')
  await view.get('[role="group"] button').trigger('click')
  await vi.waitFor(() => expect(action('Continuer').disabled).toBe(false))
  action('Continuer').click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('register'))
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
  await vi.waitFor(() => expect(view.text()).toContain('Bientôt disponible'))
  expect(calls.every((path) => path === detail || path.startsWith('/api/auth/'))).toBe(true)
})

it('keeps the contact through an existing account sign-in and its original verification', async () => {
  const { router, view, input, authenticate, calls } = await browse(undefined, false)
  await authenticate('S’inscrire')
  await view.get('[role="group"] button').trigger('click')
  await vi.waitFor(() => expect(action('Continuer').disabled).toBe(false))
  action('Continuer').click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('register'))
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
  await vi.waitFor(() => expect(view.text()).toContain('Bientôt disponible'))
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
  await vi.waitFor(() => expect(view.text()).toContain('Bientôt disponible'))
})

it('never offers contact on the owner’s own profile', async () => {
  const { view } = await browse('owner')
  expect(view.text()).toContain('Léa D.')
  expect(view.text()).not.toContain('Contacter')
  expect(view.text()).not.toContain('Bientôt disponible')
})

it('keeps the cancellation destination local, even with an invalid contact query', async () => {
  const { router, view } = await browse()
  await router.push({ name: 'login', query: { contact: 'https://example.test/' } })
  await flushPromises()
  await view.get('button').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
})

it('returns from account choice without losing the requested profile or sending anything', async () => {
  const { view, router, authenticate, calls } = await browse()
  await authenticate('S’inscrire')
  await view.get('button').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(profilePath))
  await vi.waitFor(() => expect(view.text()).toContain('Léa D.'))
  expect(calls).toEqual([detail, detail])
})
