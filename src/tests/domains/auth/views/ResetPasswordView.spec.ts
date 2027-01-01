import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { createAppRouter } from '@/router'
import { capturePasswordResetLink, takePasswordResetToken } from '@/domains/auth/passwordResetLink'
import { deferred } from '@/tests/deferred'

const email = 'person@example.test'
const token = 'a'.repeat(43)
const link = '/nouveau-mot-de-passe#token=' + token
enableAutoUnmount(afterEach)
afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
  history.replaceState(null, '', '/')
})

async function setup(first = Response.json({ email }), path = link, session?: Promise<Response>) {
  const pinia = createPinia()
  const request = vi.fn<typeof fetch>().mockImplementation(async (url) => {
    if (session && new URL(String(url)).pathname === '/api/auth/me') return session
    return first
  })
  vi.stubGlobal('fetch', request)
  history.replaceState(null, '', path)
  capturePasswordResetLink()
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push(location.pathname)
  const view = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await flushPromises()
  const fill = async (password: string, repeat = password) => {
    await view.get('[name=newPassword]').setValue(password)
    await view.get('[name=confirmPassword]').setValue(repeat)
  }
  return { request, router, view, fill, submit: () => view.get('form').trigger('submit') }
}

it('clears the fragment and checks the link without keeping it or logging in', async () => {
  const { view, request, router, fill, submit } = await setup()
  expect(location.hash).toBe('')
  expect(takePasswordResetToken()).toBe('')
  expect(JSON.stringify(history.state)).not.toContain(token)
  expect(view.text()).toContain(email)
  expect(view.findAll('input[type=password][autocomplete=new-password]')).toHaveLength(2)
  expect(request.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ token }))
  await fill('😀'.repeat(7))
  await submit()
  expect(view.text()).toContain('au moins 8 caractères')
  await fill('a'.repeat(129))
  await submit()
  expect(view.text()).toContain('128 caractères')
  await fill('abcdefgh', 'abcdefgi')
  await submit()
  expect(view.text()).toContain('Les mots de passe ne correspondent pas.')
  await view.get('[name=newPassword]').setValue('abcdefgi')
  expect(view.text()).not.toContain('Les mots de passe ne correspondent pas.')
  expect(request).toHaveBeenCalledTimes(1)
  const reply = deferred<Response>()
  request.mockReturnValueOnce(reply.promise)
  await fill('abcdefgh')
  await submit()
  await submit()
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls[1]?.[1]?.body).toBe(JSON.stringify({ token, newPassword: 'abcdefgh' }))
  reply.resolve(new Response(null, { status: 204 }))
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(view.text()).toContain('Votre mot de passe a été réinitialisé.')
  expect(view.get('main').attributes('aria-describedby')).toBe('reset-confirmation')
  expect(request).toHaveBeenCalledTimes(2)
  await router.replace({ name: 'forgot-password' })
  await router.replace({ name: 'login' })
  expect(view.text()).not.toContain('Votre mot de passe a été réinitialisé.')
})

it.each([email, 'someone.else@example.test'])(
  'waits for the existing session and clears only the reset account (%s)',
  async (sessionEmail) => {
    sessionStorage.setItem('epolia.access-token', 'session')
    const session = deferred<Response>()
    const { request, view, router, fill, submit } = await setup(
      Response.json({ email }),
      link,
      session.promise,
    )
    expect(view.find('form').exists()).toBe(false)
    session.resolve(
      Response.json({ id: 'id', email: sessionEmail, emailVerified: true, roles: ['STUDENT'] }),
    )
    await flushPromises()
    request.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await fill('newvalue')
    await submit()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
    expect(sessionStorage.getItem('epolia.access-token')).toBe(
      sessionEmail === email ? null : 'session',
    )
  },
)

it.each([link, '/nouveau-mot-de-passe'])(
  'returns to the request form for an invalid link (%#)',
  async (path) => {
    const { router, request, view } = await setup(
      Response.json({ code: 'INVALID_RESET_LINK' }, { status: 400 }),
      path,
    )
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('forgot-password'))
    expect(view.text()).toContain('Ce lien n’est plus valide. Demandez un nouveau lien.')
    expect(request).toHaveBeenCalledTimes(path === link ? 1 : 0)
  },
)

it('allows retrying after a network error and handles reuse or expiry at submission', async () => {
  const { router, request, view, fill, submit } = await setup(new Response(null, { status: 503 }))
  expect(view.find('form').exists()).toBe(false)
  request.mockResolvedValueOnce(Response.json({ email }))
  await view
    .findAll('button')
    .find((b) => b.text() === 'Réessayer')!
    .trigger('click')
  await flushPromises()
  await fill('abcdefgh')
  request.mockResolvedValueOnce(Response.json({ code: 'PASSWORD_UNCHANGED' }, { status: 400 }))
  await submit()
  await flushPromises()
  expect(view.text()).toContain('Choisissez un autre mot de passe.')
  await fill('x'.repeat(128))
  request.mockResolvedValueOnce(Response.json({ code: 'INVALID_RESET_LINK' }, { status: 400 }))
  await submit()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('forgot-password'))
  expect(view.text()).toContain('Ce lien n’est plus valide.')
})

it('explains a rate limit while checking the reset link', async () => {
  const { view } = await setup(new Response(null, { status: 429 }))
  expect(view.text()).toContain('Veuillez patienter avant de réessayer.')
})
it('explains a rate limit while confirming a new password', async () => {
  const { view, fill, submit, request } = await setup()
  request.mockResolvedValueOnce(new Response(null, { status: 429 }))
  await fill('new-password')
  await submit()
  await flushPromises()
  expect(view.text()).toContain('Veuillez patienter avant de réessayer.')
})
