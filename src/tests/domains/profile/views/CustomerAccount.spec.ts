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
const identity = { userId: 'owner', firstName: 'Camille', lastName: 'Martin' }

async function openAccount(
  roles: AccountRoleEnum[] = [Customer],
  verified = true,
  profile = async () => Response.json(identity),
) {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  const user = { id: 'owner', email: 'owner@example.test', emailVerified: verified, roles }
  const readProfile = vi.fn(profile)
  const request = vi.fn<typeof fetch>(async (url, options) => {
    const path = new URL(String(url)).pathname
    if (path === '/api/auth/me') return Response.json(user)
    if (path === '/api/user-profiles/me' && !options?.method) return readProfile()
    throw new Error('Unexpected request: ' + path)
  })
  vi.stubGlobal('fetch', request)
  if (roles.length) sessionStorage.setItem('epolia.access-token', 'test-token')
  await router.push('/compte/particulier')
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await flushPromises()
  return { wrapper, router, auth: useAuthStore(pinia), readProfile, request }
}

it.each([
  { roles: [], verified: false, destination: 'login' },
  { roles: [Customer], verified: false, destination: 'email-verification' },
  { roles: [Student], verified: true, destination: 'home' },
])(
  'redirects to $destination without requesting private data',
  async ({ roles, verified, destination }) => {
    const { router, readProfile } = await openAccount(roles, verified)
    expect(router.currentRoute.value.name).toBe(destination)
    expect(readProfile).not.toHaveBeenCalled()
  },
)

it('shows only the current account identity and initials', async () => {
  const { wrapper, request } = await openAccount([Customer], true, async () =>
    Response.json({
      ...identity,
      city: 'Private city',
      photoUrl: 'https://example.test/untrusted',
    }),
  )
  expect(wrapper.get('h1').text()).toBe('Mon compte')
  expect(wrapper.text()).toContain('Camille Martin')
  expect(wrapper.text()).toContain('CM')
  expect(wrapper.text()).not.toContain('Private city')
  expect(wrapper.find('img').exists()).toBe(false)
  const profileCall = request.mock.calls.find(([url]) =>
    String(url).endsWith('/api/user-profiles/me'),
  )
  expect(new Headers(profileCall?.[1]?.headers).get('Authorization')).toBe('Bearer test-token')
  expect(profileCall?.[1]?.cache).toBe('no-store')
})

it('rejects a mismatched account and retries with the current identity', async () => {
  const { wrapper, readProfile } = await openAccount([Customer], true, async () =>
    Response.json({ ...identity, userId: 'someone-else' }),
  )
  expect(wrapper.text()).not.toContain('Camille')
  readProfile.mockResolvedValueOnce(Response.json({ ...identity, lastName: null }))
  const retry = wrapper.findAll('button').find((button) => button.text() === 'Réessayer')!
  retry.element.focus()
  await retry.trigger('click')
  await flushPromises()
  expect(document.activeElement).toBe(wrapper.get('h1').element)
  expect(wrapper.text()).toContain('Camille')
  expect(wrapper.text()).not.toContain('Martin')
})

it('does not restore an old identity when the session changes during JSON parsing', async () => {
  const delayed = deferred<typeof identity>()
  const response = Response.json({})
  const json = vi.spyOn(response, 'json').mockReturnValue(delayed.promise)
  const { auth, wrapper, readProfile } = await openAccount([Customer], true, async () => response)
  expect(json).toHaveBeenCalled()
  readProfile.mockResolvedValueOnce(
    Response.json({ ...identity, userId: 'next', firstName: 'Lou' }),
  )
  auth.user = { ...auth.user!, id: 'next' }
  await flushPromises()
  delayed.resolve(identity)
  await flushPromises()
  expect(wrapper.text()).toContain('Lou Martin')
  expect(wrapper.text()).not.toContain('Camille')
})

it('opens the current home from Explorer and returns through the active account tab', async () => {
  const { wrapper, router } = await openAccount()
  expect(wrapper.get('nav [aria-current="page"]').text()).toBe('Compte')
  await wrapper.get('nav a[href="/"]').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
  expect(wrapper.get('nav [aria-current="page"]').text()).toBe('Explorer')
  expect(wrapper.find('header button').exists()).toBe(false)
  await wrapper.get('nav a[href="/compte/particulier"]').trigger('click')
  await vi.waitFor(() => expect(document.activeElement).toBe(wrapper.get('h1').element))
  expect(wrapper.get('h1').text()).toBe('Mon compte')
})

it('switches between both active profiles without starting a registration', async () => {
  const { wrapper, router, request } = await openAccount([Customer, Student])
  const link = wrapper.get('main a')
  expect(link.text()).toBe('Passer au profil étudiant')
  await link.trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-dashboard'))
  await wrapper.get('button[aria-label="Options du compte"]').trigger('click')
  const back = document.querySelector<HTMLAnchorElement>(
    '[role="dialog"] a[href="/compte/particulier"]',
  )
  expect(back?.textContent?.trim()).toBe('Mon compte particulier')
  back!.click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('customer-account'))
  expect(request.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
})

it('explains unavailable actions and restores focus on Escape without requesting data', async () => {
  const { wrapper, request } = await openAccount()
  request.mockClear()
  for (const label of [
    'Missions',
    'Messages',
    'Ajouter une photo',
    'Modifier mon mot de passe',
    'Faire un signalement',
  ]) {
    const trigger = wrapper.findAll('button').find((item) => item.text() === label)!
    trigger.element.focus()
    await trigger.trigger('click')
    await flushPromises()
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.querySelector('h2')?.textContent).toBe(label)
    expect(dialog?.textContent).toContain('Bientôt disponible')
    dialog!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger.element))
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  }
  expect(request).not.toHaveBeenCalled()
})

it('lets the customer cancel or confirm logging out', async () => {
  const { wrapper, router } = await openAccount()
  const trigger = wrapper.findAll('button').find((button) => button.text() === 'Se déconnecter')!
  trigger.element.focus()
  await trigger.trigger('click')
  await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('Annuler'))
  const cancel = document.activeElement as HTMLElement
  cancel.click()
  await vi.waitFor(() => expect(document.activeElement).toBe(trigger.element))
  expect(router.currentRoute.value.name).toBe('customer-account')
  await trigger.trigger('click')
  await flushPromises()
  document.querySelector<HTMLButtonElement>('[role="alertdialog"] button')!.click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(sessionStorage.getItem('epolia.access-token')).toBeNull()
  expect(document.body.textContent).not.toContain('Camille Martin')
})

it('dismisses the logout confirmation if the account changes', async () => {
  const { wrapper, auth, readProfile } = await openAccount()
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'Se déconnecter')!
    .trigger('click')
  await flushPromises()
  expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
  readProfile.mockResolvedValueOnce(
    Response.json({ ...identity, userId: 'next', firstName: 'Lou' }),
  )
  auth.user = { ...auth.user!, id: 'next' }
  await flushPromises()
  expect(document.querySelector('[role="alertdialog"]')).toBeNull()
  expect(wrapper.text()).toContain('Lou Martin')
  expect(readProfile).toHaveBeenCalledTimes(2)
})
