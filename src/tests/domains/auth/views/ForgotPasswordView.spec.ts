import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { createAppRouter } from '@/router'
import { deferred } from '@/tests/deferred'

const email = 'person@example.test'
const contact = 'fa7ee2ce-941c-4c7a-9caf-aaa02eed16cb'
enableAutoUnmount(afterEach)
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

async function setup() {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  const request = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => new Response(null, { status: 202 }))
  vi.stubGlobal('fetch', request)
  await router.push({ name: 'login', query: { contact } })
  const view = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await flushPromises()
  const input = () => view.get<HTMLInputElement>('[name=email]')
  await input().setValue(email)
  await view.get('[name=password]').setValue('private')
  await view.get('a[href^="/mot-de-passe-oublie"]').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('forgot-password'))
  await flushPromises()
  return { router, view, request, input, submit: () => view.get('form').trigger('submit') }
}

it('prefills the address in memory and preserves the contact on return', async () => {
  const { router, input, view, submit, request } = await setup()
  expect(input().element.value).toBe(email)
  expect(router.currentRoute.value.fullPath).toBe('/mot-de-passe-oublie?contact=' + contact)
  const reply = deferred<Response>()
  request.mockReturnValueOnce(reply.promise)
  await submit()
  await submit()
  expect(request).toHaveBeenCalledTimes(1)
  const [url, options] = request.mock.calls[0]!
  expect(String(url)).toMatch(/\/api\/auth\/password-reset\/request$/)
  expect(options?.body).toBe(JSON.stringify({ email }))
  reply.resolve(new Response(null, { status: 202 }))
  await flushPromises()
  expect(view.text()).toContain(
    'Si un compte correspond à cette adresse, vous recevrez un lien de réinitialisation.',
  )
  expect(view.text()).not.toContain(email)
  await view.get('a[href^="/connexion"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.contact).toBe(contact)
  expect(view.get<HTMLInputElement>('[name=password]').element.value).toBe('')
})

it('preserves the cooldown on back, allows correction and permits a resend after one minute', async () => {
  const { submit, request, view, input } = await setup()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  await submit()
  await flushPromises()
  await vi.advanceTimersByTimeAsync(15000)
  const back = () => view.get('header button').trigger('click')
  await back()
  await input().setValue(email.toUpperCase())
  await submit()
  expect(view.text()).toContain('0:45')
  expect(request).toHaveBeenCalledTimes(1)
  await back()
  await input().setValue('other@example.test')
  await submit()
  await flushPromises()
  expect(request).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(60000)
  const resend = view.findAll('button').find((b) => b.text() === 'Renvoyer le lien')!
  await resend.trigger('click')
  expect(request).toHaveBeenCalledTimes(3)
})

it('focuses errors without claiming a request was successful', async () => {
  const { input, submit, request, view } = await setup()
  await input().setValue('invalid')
  await submit()
  await flushPromises()
  expect(document.activeElement).toBe(input().element)
  expect(request).not.toHaveBeenCalled()
  await input().setValue(email)
  request.mockResolvedValueOnce(new Response(null, { status: 503 }))
  await submit()
  await flushPromises()
  expect(view.get('[role=alert]').text()).toContain('de notre côté')
  expect(document.activeElement).toBe(view.get('[role=alert]').element)
  expect(view.text()).not.toContain('Vérifiez votre boîte mail')
})

it('announces a neutral wait when a reset request is limited', async () => {
  const { submit, request, view } = await setup()
  request.mockResolvedValueOnce(Response.json({ message: 'private diagnostic' }, { status: 429 }))
  await submit()
  await flushPromises()
  expect(view.get('[role=alert]').text()).toBe('Veuillez patienter avant de réessayer.')
  expect(view.text()).not.toContain(email)
})
