import { createPinia } from 'pinia'
import { createMemoryHistory, RouterView } from 'vue-router'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { createAppRouter } from '@/router'
import { ApiError } from '@/shared/api/apiClient'
import { deferred } from '@/tests/deferred'

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

async function stayOnForm() {
  await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeTruthy())
  const stay = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button'),
  ).find((button) => button.textContent?.trim() === 'Rester')
  stay!.click()
  await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeNull())
}

async function setup(status = 'DRAFT', step = 'identity') {
  const pinia = createPinia()
  const auth = useAuthStore(pinia)
  auth.user = { id: 'student', roles: [AccountRoleEnum.Student], email: null, emailVerified: true }
  vi.spyOn(auth, 'restore').mockResolvedValue()
  const profile = { description: 'Initial', travelRadiusKm: null, status, missing: ['city'] }
  const write = vi.fn(async (body: object) => Response.json(Object.assign(profile, body)))
  const writeDraftCity = vi
    .fn<(city: string | null) => Promise<Response>>()
    .mockRejectedValue(new ApiError(409, 'Not a draft', 'STUDENT_PROFILE_NOT_DRAFT'))
  const request = vi.spyOn(auth, 'authenticatedFetch').mockImplementation(async (path, options) => {
    if (path === '/api/user-profiles/me') {
      if (options?.method === 'PATCH' && new Headers(options.headers).has('If-Student-Draft')) {
        return writeDraftCity(JSON.parse(String(options.body)).city)
      }
      return Response.json({ city: null })
    }
    if (path === '/api/student-profiles/me') {
      if (options?.method === 'PATCH') return write(JSON.parse(String(options.body)))
      return Response.json(profile)
    }
    if (path === '/api/student-educations/me') return Response.json([])
    if (path === '/api/student-educations' && options?.method === 'POST')
      return Response.json({
        ...JSON.parse(String(options.body)),
        id: 'course',
        source: 'MANUAL',
        level: null,
        studyFieldId: null,
        catalogCampusId: null,
      })
    throw new Error('Unexpected request ' + path)
  })
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push({ name: 'student-' + step })
  const wrapper = mount(RouterView, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  await flushPromises()
  function action(label: string) {
    return wrapper.findAll('button').find((button) => button.text() === label)!
  }
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const tick = async () => {
    await vi.advanceTimersByTimeAsync(1300)
    await flushPromises()
  }
  const finish = async () => {
    vi.useRealTimers()
    await action('Enregistrer et finir plus tard').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-dashboard'))
  }
  return { auth, profile, wrapper, router, request, write, writeDraftCity, tick, action, finish }
}

it('coalesces edits and records a partial draft without advancing or publishing', async () => {
  const { wrapper, write, tick, router, finish } = await setup()
  expect(wrapper.text()).toContain('Vos réponses sont aussi enregistrées automatiquement.')
  const input = wrapper.get('textarea')
  await input.setValue('Une')
  await input.setValue('Une description')
  expect(write).not.toHaveBeenCalled()
  await tick()
  expect(write).toHaveBeenCalledExactlyOnceWith({
    description: 'Une description',
    travelRadiusKm: null,
  })
  expect(wrapper.text()).toContain('Enregistré à')
  expect(router.currentRoute.value.name).toBe('student-identity')
  await finish()
  expect(write).toHaveBeenCalledTimes(1)
})

it.each(['VISIBLE', 'SUSPENDED'])('requires deliberate saving for a %s profile', async (status) => {
  const { wrapper, write, tick, finish } = await setup(status)
  expect(wrapper.text()).not.toContain('automatiquement')
  await wrapper.get('textarea').setValue('Changement')
  await tick()
  expect(write).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('Ces informations ne sont pas encore enregistrées.')
  await finish()
  expect(write).toHaveBeenCalledExactlyOnceWith({ description: 'Changement', travelRadiusKm: null })
})

it('rechecks publication at save time and never changes a newly visible profile automatically', async () => {
  const { profile, wrapper, write, tick } = await setup()
  await wrapper.get('textarea').setValue('Changement')
  profile.status = 'VISIBLE'
  await tick()
  expect(write).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('Ces informations ne sont pas encore enregistrées.')
  expect(wrapper.text()).not.toContain('automatiquement')
})

it('stops automatic saves when publication wins the race on the server', async () => {
  const { wrapper, write, tick, request, finish } = await setup()
  write.mockRejectedValueOnce(new ApiError(409, 'Not a draft', 'STUDENT_PROFILE_NOT_DRAFT'))
  await wrapper.get('textarea').setValue('À confirmer')
  await tick()
  const sent = () => request.mock.calls.filter(([, opt]) => opt?.method === 'PATCH')
  expect(new Headers(sent()[0]![1]?.headers).get('If-Student-Draft')).toBe('true')
  expect(wrapper.text()).toContain('Ces informations ne sont pas encore enregistrées.')
  await tick()
  expect(write).toHaveBeenCalledTimes(1)
  await finish()
  expect(new Headers(sent()[1]![1]?.headers).has('If-Student-Draft')).toBe(false)
})

async function selectCity() {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        Response.json([{ nom: 'Lyon', codeDepartement: '69', codesPostaux: ['69001'] }]),
      ),
  )
  const step = await setup()
  const { wrapper } = step
  const field = wrapper.get('input[role="combobox"]')
  await field.trigger('click')
  await field.setValue('Lyon')
  await flushPromises()
  await wrapper.get('[role="option"]').trigger('click')
  await wrapper.get('textarea').setValue('Modifiée')
  return { ...step, field }
}

it('retries the corrected city after a lost response during autosave', async () => {
  const { wrapper, profile, tick, writeDraftCity, field } = await selectCity()
  writeDraftCity
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce(Response.json({ city: null }))
  await tick()
  expect(profile.description).toBe('Modifiée')
  expect(writeDraftCity).toHaveBeenCalledWith('Lyon (69)')
  expect(wrapper.get<HTMLInputElement>('[role=combobox]').element.value).toBe('Lyon (69)')
  expect(wrapper.text()).toContain('Enregistrement non confirmé. Vos réponses restent à l’écran.')
  await field.setValue('')
  await tick()
  expect(writeDraftCity).toHaveBeenLastCalledWith(null)
  expect(wrapper.text()).toContain('Enregistré à')
})

it('keeps a reverted description dirty after a conflict on the second write', async () => {
  const { wrapper, profile, tick, finish, field } = await selectCity()
  await tick()
  expect(profile.description).toBe('Modifiée')
  await field.setValue('')
  await wrapper.get('textarea').setValue('Initial')
  expect(wrapper.text()).toContain('Ces informations ne sont pas encore enregistrées.')
  await finish()
  expect(profile.description).toBe('Initial')
})

it('never saves pending edits under another account', async () => {
  const { auth, wrapper, write, tick } = await setup()
  await wrapper.get('textarea').setValue('Privé')
  auth.user = { ...auth.user!, id: 'another' }
  await tick()
  expect(write).not.toHaveBeenCalled()
})

it('flushes a valid draft before leaving instead of waiting for the timer', async () => {
  const { wrapper, write, finish } = await setup()
  await wrapper.get('textarea').setValue('Dernière saisie')
  await finish()
  expect(write).toHaveBeenCalledExactlyOnceWith({
    description: 'Dernière saisie',
    travelRadiusKm: null,
  })
})

it('retains the most recent text when a slow save completes', async () => {
  const { wrapper, write, tick } = await setup()
  const slow = deferred<Response>()
  write.mockReturnValueOnce(slow.promise)
  const input = wrapper.get('textarea')
  await input.setValue('Ancien')
  await tick()
  expect(wrapper.text()).toContain('Enregistrement…')
  await input.setValue('Dernier')
  await tick()
  slow.resolve(Response.json({ description: 'Ancien', travelRadiusKm: null }))
  await flushPromises()
  expect(input.element.value).toBe('Dernier')
  expect(wrapper.text()).not.toContain('Enregistré à')
  await tick()
  expect(write).toHaveBeenCalledTimes(2)
  expect(write).toHaveBeenLastCalledWith({ description: 'Dernier', travelRadiusKm: null })
})

it('keeps unsaved text after failure and retries only on request', async () => {
  const { wrapper, write, tick, action } = await setup()
  write.mockRejectedValueOnce(new Error('Unavailable'))
  await wrapper.get('textarea').setValue('Conserver')
  await tick()
  expect(wrapper.text()).toContain('Enregistrement non confirmé. Vos réponses restent à l’écran.')
  await tick()
  expect(write).toHaveBeenCalledTimes(1)
  await action('Réessayer').trigger('click')
  await flushPromises()
  expect(write).toHaveBeenCalledTimes(2)
  expect(wrapper.text()).toContain('Enregistré à')
})

it('keeps a refusal visible until correction without repeating the failed submission', async () => {
  const { wrapper, write, tick, action } = await setup()
  const refusal = new ApiError(400, 'internal', 'VALIDATION_ERROR')
  write.mockRejectedValueOnce(refusal).mockRejectedValueOnce(refusal)
  const input = wrapper.get('textarea')
  input.element.focus()
  await input.setValue('Premier texte')
  await tick()
  const message = 'Vos réponses restent à l’écran. Vérifiez votre saisie, puis réessayez.'
  expect(wrapper.text()).toContain(message)
  expect(document.activeElement).toBe(input.element)
  await action('Continuer').trigger('click')
  await flushPromises()
  await tick()
  expect(write).toHaveBeenCalledTimes(2)
  expect(wrapper.text().split(message)).toHaveLength(2)
  expect(wrapper.text()).not.toContain('Vérifiez votre connexion')
  expect(wrapper.text()).not.toContain('enregistrées automatiquement')
  expect(document.activeElement?.textContent).toBe(message)
  await input.setValue('Correction')
  expect(wrapper.text()).not.toContain(message)
  await tick()
  expect(write).toHaveBeenLastCalledWith({ description: 'Correction', travelRadiusKm: null })
  expect(wrapper.text()).toContain('Enregistré à')
})

it('does not blame the input when the draft check fails before any write', async () => {
  const { wrapper, request, write, tick } = await setup()
  request.mockRejectedValueOnce(new ApiError(400, 'internal', 'VALIDATION_ERROR'))
  await wrapper.get('textarea').setValue('Texte')
  await tick()
  expect(write).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('Enregistrement non confirmé. Vos réponses restent à l’écran.')
})

it('does not apply an old refusal to a new answer', async () => {
  const { wrapper, write, tick } = await setup()
  const slow = deferred<void>()
  write.mockImplementationOnce(async () => {
    await slow.promise
    throw new ApiError(400, 'internal', 'VALIDATION_ERROR')
  })
  const input = wrapper.get('textarea')
  await input.setValue('Ancien')
  await tick()
  await input.setValue('Correction')
  slow.resolve()
  await flushPromises()
  expect(wrapper.text()).not.toContain('Vérifiez votre saisie')
  await tick()
  expect(write).toHaveBeenLastCalledWith({ description: 'Correction', travelRadiusKm: null })
  expect(wrapper.text()).toContain('Enregistré à')
})

it('does not silently retry a submission with an unknown outcome', async () => {
  const { wrapper, write, tick, action } = await setup()
  write.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await wrapper.get('textarea').setValue('Texte')
  await action('Continuer').trigger('click')
  await flushPromises()
  await tick()
  expect(write).toHaveBeenCalledTimes(1)
  expect(wrapper.text()).toContain('Enregistrement non confirmé. Vos réponses restent à l’écran.')
})

it.each([
  ['identity', 'Continuer', new ApiError(400, 'internal', 'VALIDATION_ERROR')],
  ['identity', 'Continuer', new TypeError('Failed to fetch')],
  ['edit-identity', 'Enregistrer', new TypeError('Failed to fetch')],
] as const)(
  'warns about a possible partial save before leaving %s after %s (%s)',
  async (step, label, error) => {
    const { wrapper, write, router, action } = await setup('DRAFT', step)
    write.mockRejectedValueOnce(error)
    await wrapper.get('textarea').setValue('Texte à conserver')
    await action(label).trigger('click')
    await flushPromises()
    vi.useRealTimers()
    const leave = router.push({ name: 'student-dashboard' })
    await vi.waitFor(() => expect(document.querySelector('[role=alertdialog]')).toBeTruthy())
    const dialog = document.querySelector('[role=alertdialog]')!
    expect(dialog.textContent).toContain('Certaines modifications risquent d’être perdues.')
    expect(dialog.textContent).toContain('Quitter quand même')
    expect(write).toHaveBeenCalledTimes(1)
    await stayOnForm()
    await leave
    expect(wrapper.get('textarea').element.value).toBe('Texte à conserver')
  },
)

it('waits for connectivity before saving', async () => {
  const { wrapper, write, tick } = await setup()
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  window.dispatchEvent(new Event('offline'))
  await wrapper.get('textarea').setValue('Hors ligne')
  await tick()
  expect(wrapper.text()).toContain('Vous êtes hors connexion')
  expect(write).not.toHaveBeenCalled()
  online.mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  await tick()
  expect(write).toHaveBeenCalledTimes(1)
})

it('creates a course once and retains its identifier for the proof step', async () => {
  const { wrapper, action, request, tick, router } = await setup('DRAFT', 'studies')
  await action('Saisir ma formation manuellement').trigger('click')
  await action('Saisir le nom de ma formation').trigger('click')
  const [school, title] = wrapper.findAll('input[type="text"][required]')
  await school!.setValue('Université')
  await title!.setValue('Master')
  await tick()
  expect(request.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  await wrapper.get('input[type=date]').setValue('2025-09-01')
  await wrapper.get('form').trigger('focusin')
  await tick()
  expect(request.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  await wrapper.get('form').trigger('focusout')
  await tick()
  expect(request.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1)
  expect(router.currentRoute.value.name).toBe('student-studies')
  expect(wrapper.text()).toContain('Enregistré à')
  vi.useRealTimers()
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-verification'))
  expect(request.mock.calls.filter(([, options]) => options?.method)).toHaveLength(1)
  expect(sessionStorage.getItem('epolia:active-education:["student",false]')).toBe('course')
})

it.each(['DRAFT', 'VISIBLE'])(
  'saves identity only on request in the %s profile editor',
  async (status) => {
    const { wrapper, write, tick, action, router } = await setup(status, 'edit-identity')
    expect(wrapper.get('h1').text()).toBe('Informations personnelles')
    expect(wrapper.get('header button img').attributes('alt')).toBe('')
    expect(wrapper.text()).not.toContain('Enregistrer et finir plus tard')
    expect(wrapper.find('[aria-current="step"]').exists()).toBe(false)
    const input = wrapper.get('textarea')
    await input.setValue('Updated description')
    await tick()
    expect(write).not.toHaveBeenCalled()
    vi.useRealTimers()
    await action('Retour au tableau de bord').trigger('click')
    await stayOnForm()
    expect(input.element.value).toBe('Updated description')
    expect(write).not.toHaveBeenCalled()
    await action('Enregistrer').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-dashboard'))
    expect(write).toHaveBeenCalledExactlyOnceWith({
      description: 'Updated description',
      travelRadiusKm: null,
    })
  },
)
