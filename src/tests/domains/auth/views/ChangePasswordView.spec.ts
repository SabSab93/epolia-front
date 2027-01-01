import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { createAppRouter } from '@/router'
import { deferred } from '@/tests/deferred'

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

const { Customer, Student } = AccountRoleEnum
const account = '/compte/particulier'
const path = account + '/mot-de-passe'
const confirmation = 'Votre mot de passe a été modifié.'
const replacement = ' ' + 'a'.repeat(6) + ' '

async function openForm(roles = [Customer], verified = true) {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  const auth = useAuthStore(pinia)
  const user = {
    id: 'owner',
    email: 'owner@example.test',
    emailVerified: verified,
    roles,
    status: 'ACTIVE',
  }
  const change = vi.fn<(options: RequestInit) => Promise<Response>>(async () =>
    Response.json({ user, accessToken: 'replacement' }),
  )
  const profile = vi.fn<(options: RequestInit) => Promise<Response>>(async () =>
    Response.json({ userId: user.id, firstName: 'Camille', lastName: 'Martin' }),
  )
  vi.stubGlobal('fetch', async (url: URL, options: RequestInit) => {
    if (url.pathname === '/api/auth/me') return Response.json(user)
    if (url.pathname === '/api/user-profiles/me') return profile(options)
    if (url.pathname === '/api/auth/password') return change(options)
    throw new Error('Unexpected request')
  })
  if (roles.length) sessionStorage.setItem('epolia.access-token', 'initial')
  await router.push(path)
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await flushPromises()
  const current = () => wrapper.get<HTMLInputElement>('input[name=currentPassword]')
  const next = () => wrapper.get<HTMLInputElement>('input[name=newPassword]')
  async function submit(password = replacement, previous = 'existing') {
    await current().setValue(previous)
    await next().setValue(password)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }
  return { wrapper, router, auth, change, profile, current, next, submit, user }
}

it.each([
  { roles: [], verified: false, destination: 'login' },
  { roles: [Customer], verified: false, destination: 'email-verification' },
  { roles: [Student], verified: true, destination: 'home' },
])(
  'protects direct access and redirects to $destination',
  async ({ roles, verified, destination }) => {
    const { router, change } = await openForm(roles, verified)
    expect(router.currentRoute.value.name).toBe(destination)
    expect(change).not.toHaveBeenCalled()
  },
)

it('offers two password fields, independent visibility and cancellation without saving', async () => {
  const { wrapper, router, current, next, change } = await openForm()
  expect(wrapper.text()).not.toContain('vos deux profils')
  expect(wrapper.findAll('input[type=password]')).toHaveLength(2)
  expect(current().attributes('autocomplete')).toBe('current-password')
  expect(next().attributes('autocomplete')).toBe('new-password')
  expect(wrapper.text()).toContain('8 caractères minimum.')
  await next().setValue(replacement)
  await wrapper.get('button[aria-label="Afficher Nouveau mot de passe"]').trigger('click')
  expect(next().attributes('type')).toBe('text')
  expect(current().attributes('type')).toBe('password')
  await wrapper.get('main button').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(account))
  expect(change).not.toHaveBeenCalled()
  expect(wrapper.text()).not.toContain(confirmation)
  await wrapper.get('a[href="' + path + '"]').trigger('click')
  await vi.waitFor(() => expect(next().element.value).toBe(''))
})

it('validates length in Unicode characters and rejects reuse before submitting', async () => {
  const { wrapper, change, current, next, submit } = await openForm()
  await submit(replacement, '')
  expect(document.activeElement).toBe(current().element)
  await submit('😀'.repeat(7))
  expect(document.activeElement).toBe(next().element)
  expect(wrapper.text()).toContain('au moins 8 caractères')
  await submit('a'.repeat(129))
  expect(wrapper.text()).toContain('128 caractères')
  await submit(replacement, replacement)
  expect(wrapper.text()).toContain('Choisissez un autre mot de passe.')
  expect(change).not.toHaveBeenCalled()
})

it('accepts eight characters, keeps the active profile and announces success once', async () => {
  const { wrapper, router, auth, submit, profile, change } = await openForm([Student, Customer])
  expect(auth.activeProfile).toBe(Customer)
  expect(wrapper.text()).toContain('Ce mot de passe sert pour vos deux profils.')
  await submit()
  await vi.waitFor(() => expect(wrapper.text()).toContain(confirmation))
  expect(document.activeElement).toBe(wrapper.get('h1').element)
  expect(wrapper.get('h1').attributes('aria-describedby')).toBe('password-success')
  expect(wrapper.get('#password-success').text()).toBe(confirmation)
  const options = change.mock.calls[0]![0]!
  expect(options.method).toBe('POST')
  expect(new Headers(options.headers).get('Authorization')).toBe('Bearer initial')
  expect(JSON.parse(String(options.body))).toEqual({
    currentPassword: 'existing',
    newPassword: replacement,
  })
  expect(new Headers(profile.mock.calls[0]![0]!.headers).get('Authorization')).toBe(
    'Bearer replacement',
  )
  expect(sessionStorage.getItem('epolia.access-token')).toBe('replacement')
  expect(sessionStorage.getItem('epolia.customer-profile')).toBe('owner')
  expect(auth.activeProfile).toBe(Customer)
  await router.push(path)
  await router.push(account)
  await flushPromises()
  expect(wrapper.text()).not.toContain(confirmation)
})

it('clears and focuses only the incorrect current password and allows a retry', async () => {
  const { wrapper, auth, change, submit, current, next } = await openForm()
  change.mockResolvedValueOnce(
    Response.json({ code: 'CURRENT_PASSWORD_INCORRECT' }, { status: 400 }),
  )
  await submit()
  expect(auth.isAuthenticated).toBe(true)
  expect(wrapper.text()).toContain('Vérifiez votre mot de passe actuel.')
  expect(document.activeElement).toBe(current().element)
  expect(current().element.value).toBe('')
  expect(next().element.value).toBe(replacement)
  await submit('😀'.repeat(128))
  await vi.waitFor(() => expect(wrapper.text()).toContain(confirmation))
})

it('distinguishes a limit from a lost response and never retries automatically', async () => {
  const { wrapper, auth, submit, change } = await openForm()
  change.mockResolvedValueOnce(Response.json({ code: 'RATE_LIMITED' }, { status: 429 }))
  await submit()
  expect(wrapper.text()).toContain('Veuillez patienter avant de réessayer.')
  change.mockRejectedValueOnce(new TypeError('Network failure'))
  await submit()
  expect(wrapper.text()).toContain('Impossible de confirmer la modification.')
  expect(wrapper.text()).not.toContain(confirmation)
  expect(auth.isAuthenticated).toBe(true)
  expect(change).toHaveBeenCalledTimes(2)
})

it('redirects an expired session to login', async () => {
  const { router, submit, change } = await openForm()
  change.mockResolvedValueOnce(Response.json({ code: 'UNAUTHORIZED' }, { status: 401 }))
  await submit()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(sessionStorage.getItem('epolia.access-token')).toBeNull()
})

it('ignores an old request rejected just before the renewed session arrives', async () => {
  const { auth, submit, change, user, profile, wrapper } = await openForm([Student, Customer])
  const pending = deferred<Response>()
  const old = deferred<Response>()
  profile.mockReturnValueOnce(old.promise)
  const priorRequest = auth.authenticatedFetch('/api/user-profiles/me')
  const rejected = expect(priorRequest).rejects.toMatchObject({ name: 'AbortError' })
  change.mockReturnValueOnce(pending.promise)
  await submit()
  old.resolve(Response.json({ code: 'UNAUTHORIZED' }, { status: 401 }))
  await flushPromises()
  expect(auth.isAuthenticated).toBe(true)
  pending.resolve(Response.json({ user, accessToken: 'renewed' }))
  await rejected
  await vi.waitFor(() => expect(wrapper.text()).toContain(confirmation))
  expect(sessionStorage.getItem('epolia.access-token')).toBe('renewed')
})

it('does not save a response for another account', async () => {
  const { auth, submit, change, user, wrapper } = await openForm()
  change.mockResolvedValueOnce(
    Response.json({ user: { ...user, id: 'other' }, accessToken: 'other' }),
  )
  await submit()
  expect(wrapper.text()).toContain('Impossible de confirmer la modification.')
  expect(auth.user?.id).toBe('owner')
  expect(sessionStorage.getItem('epolia.access-token')).toBe('initial')
})

it('ignores double submission and a delayed response after logout', async () => {
  const { wrapper, auth, submit, change, user } = await openForm()
  const pending = deferred<Response>()
  change.mockReturnValueOnce(pending.promise)
  await submit()
  await wrapper.get('form').trigger('submit')
  expect(change).toHaveBeenCalledTimes(1)
  await auth.logout()
  pending.resolve(Response.json({ user, accessToken: 'late' }))
  await flushPromises()
  expect(auth.isAuthenticated).toBe(false)
  expect(sessionStorage.getItem('epolia.access-token')).toBeNull()
  expect(auth.consumePasswordChange()).toBe(false)
})
