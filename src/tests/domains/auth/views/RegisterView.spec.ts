import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { createAppRouter } from '@/router'
import { deferred } from '@/tests/deferred'

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

function currentUser(role: AccountRoleEnum) {
  return { id: 'id', email: 'camille@example.fr', emailVerified: true, roles: [role] }
}

async function openAddress(role = AccountRoleEnum.Student, contact?: string) {
  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push({ name: 'register', query: { role, contact } })
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })

  const button = (label: string) => wrapper.findAll('button').find((item) => item.text() === label)!
  const input = (name: string) => wrapper.get<HTMLInputElement>(`input[name="${name}"]`)
  const readTerms = () => button('Lire les conditions générales d’utilisation').trigger('click')
  const submit = () => wrapper.get('form').trigger('submit')
  const submitButton = () => wrapper.get<HTMLButtonElement>('button[type="submit"]')
  async function fillForm() {
    await input('firstName').setValue('Camille')
    await input('lastName').setValue('Martin')
    await input('birthDate').setValue('2000-01-01')
    await input('password').setValue('motdepasse')
  }
  return { router, wrapper, button, submitButton, input, readTerms, submit, fillForm }
}

const email = 'camille@example.fr'
const approved = { next: 'REGISTER', registrationToken: 'A'.repeat(43) }
const accepted = () => new Response(null, { status: 202 })

// The following form tests control the final registration request independently.
async function openRegistration(role = AccountRoleEnum.Student) {
  const view = await openAddress(role)
  const finalRequest = globalThis.fetch
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(approved)))
  await view.input('email').setValue(email)
  await view.button('J’ai déjà un code').trigger('click')
  await view.input('code').setValue('032165')
  await view.submit()
  await flushPromises()
  vi.stubGlobal('fetch', finalRequest)
  return view
}

it('opens the terms from the checkbox and only checks it after accepting at the end', async () => {
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(100)
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(400)
  const { submitButton, wrapper, button, input, fillForm } = await openRegistration()
  await fillForm()

  expect(input('termsAccepted').element.checked).toBe(false)
  await input('termsAccepted').setValue(true)
  expect(button('Accepter').element.disabled).toBe(true)
  await button('Revenir au formulaire').trigger('click')
  expect(input('termsAccepted').element.checked).toBe(false)
  expect(document.activeElement).toBe(input('termsAccepted').element)
  expect(submitButton().element.disabled).toBe(false)

  await input('termsAccepted').setValue(true)
  const region = wrapper.get('[aria-label="Texte des conditions d’utilisation"]')
  expect(region.attributes('tabindex')).toBe('0')
  expect(document.activeElement).toBe(region.element)
  const hintId = region.attributes('aria-describedby')
  expect(wrapper.get(`[id="${hintId}"]`).text()).toContain('Faites défiler')
  region.element.scrollTop = 299
  await region.trigger('scroll')
  expect(button('Accepter').element.disabled).toBe(false)
  const termsPanel = wrapper.get('[aria-labelledby="registration-terms-title"]')
  expect(termsPanel.get('[role="status"]').text()).toBe(
    'Vous pouvez maintenant accepter les conditions.',
  )
  await button('Accepter').trigger('click')

  expect(input('termsAccepted').element.checked).toBe(true)
  expect(document.activeElement).toBe(input('termsAccepted').element)
  expect(wrapper.text()).toContain('camille@example.fr')
  await input('termsAccepted').setValue(false)
  expect(submitButton().element.disabled).toBe(false)
})

it.each([false, true])(
  'can refuse the terms and preserve the draft (previously accepted: %s)',
  async (accepted) => {
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)
    const { wrapper, submitButton, button, input, fillForm, readTerms, submit } =
      await openRegistration()
    await fillForm()
    if (accepted) {
      await readTerms()
      await button('Accepter').trigger('click')
      expect(input('termsAccepted').element.checked).toBe(true)
    }

    await readTerms()
    expect(button('Refuser').element.disabled).toBe(false)
    await button('Refuser').trigger('click')

    expect(input('termsAccepted').element.checked).toBe(false)
    expect(wrapper.text()).toContain('camille@example.fr')
    expect(submitButton().element.disabled).toBe(false)
    expect(document.activeElement).toBe(
      button('Lire les conditions générales d’utilisation').element,
    )
    await submit()
    expect(fetchMock).not.toHaveBeenCalled()
  },
)

it.each([AccountRoleEnum.Student, AccountRoleEnum.Customer])(
  'creates an account using the selected role (%s) and submits only once',
  async (role) => {
    const reply = deferred<Response>()
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(reply.promise)
      .mockImplementation(async (url) =>
        Response.json(
          new URL(String(url)).pathname === '/api/student-educations/me' ? [] : currentUser(role),
        ),
      )
    vi.stubGlobal('fetch', fetchMock)
    const { submitButton, router, wrapper, button, fillForm, readTerms, submit } =
      await openRegistration(role)
    await fillForm()
    expect(submitButton().element.disabled).toBe(false)
    await readTerms()
    expect(wrapper.text()).toContain('CGU à compléter')
    expect(fetchMock).not.toHaveBeenCalled()
    await button('Accepter').trigger('click')
    expect(document.activeElement).toBe(
      button('Lire les conditions générales d’utilisation').element,
    )

    await submit()
    await submit()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(submitButton().attributes('aria-busy')).toBe('true')
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      role,
      firstName: 'Camille',
      lastName: 'Martin',
      email: 'camille@example.fr',
      registrationToken: 'A'.repeat(43),
      birthDate: '2000-01-01',
      password: 'motdepasse',
      termsAccepted: true,
      termsVersion: 'cgu-test-v1',
    })

    reply.resolve(
      Response.json(
        {
          user: {
            id: 'id',
            email: 'camille@example.fr',
            emailVerified: true,
            roles: [role],
            status: 'ACTIVE',
          },
          accessToken: 'test-token',
        },
        { status: 201 },
      ),
    )
    await flushPromises()
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe(
        role === AccountRoleEnum.Student ? 'student-resume' : 'home',
      ),
    )
    expect(sessionStorage.getItem('epolia.access-token')).toBe('test-token')
    expect(fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname)).not.toContain(
      '/api/auth/email-verification',
    )
  },
)

it('preserves the draft and blocks reuse of the rejected terms version', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ code: 'TERMS_VERSION_INVALID' }, { status: 400 }))
  vi.stubGlobal('fetch', fetchMock)
  const { submitButton, wrapper, button, input, readTerms, fillForm, submit } =
    await openRegistration()
  await fillForm()
  await readTerms()
  await button('Revenir au formulaire').trigger('click')
  expect(wrapper.text()).toContain('camille@example.fr')
  expect(submitButton().element.disabled).toBe(false)
  await readTerms()
  await button('Accepter').trigger('click')
  await submit()
  await flushPromises()
  expect(wrapper.get('[role="alert"]').text()).toBe(
    'Les conditions ont changé. Réessayez plus tard.',
  )
  expect(input('firstName').element.value).toBe('Camille')
  expect(input('password').element.value).toBe('motdepasse')
  expect(wrapper.find('input[name="termsAccepted"]').exists()).toBe(false)
  expect(submitButton().element.disabled).toBe(true)
  await submit()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('blocks a role change during submission and resets the form for the next role', async () => {
  const reply = deferred<Response>()
  vi.stubGlobal(
    'fetch',
    vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(reply.promise)
      .mockImplementation(async () => Response.json(currentUser(AccountRoleEnum.Student))),
  )
  const { router, wrapper, button, input, readTerms, fillForm, submit } = await openRegistration()
  const customerRegistration = { name: 'register', query: { role: AccountRoleEnum.Customer } }
  await fillForm()
  await readTerms()
  await button('Accepter').trigger('click')
  await submit()
  await router.push(customerRegistration)
  expect(router.currentRoute.value.query.role).toBe(AccountRoleEnum.Student)

  reply.resolve(
    Response.json(
      {
        user: {
          id: 'id',
          email: 'camille@example.fr',
          emailVerified: true,
          roles: [AccountRoleEnum.Student],
          status: 'ACTIVE',
        },
        accessToken: 'test-token',
      },
      { status: 201 },
    ),
  )
  await flushPromises()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-resume'))

  await router.push(customerRegistration)
  expect(wrapper.text()).toContain('Vous êtes étudiant ?')
  expect(input('email').element.value).toBe('')
  expect(wrapper.find('input[name="termsAccepted"]').exists()).toBe(false)
})

it('recalculates the age limit when the UTC day changes after opening the form', async () => {
  vi.setSystemTime(new Date('2026-11-13T23:59:00Z'))
  try {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}, { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)
    const { button, input, readTerms, fillForm, submit } = await openRegistration()
    await fillForm()
    await input('birthDate').setValue('2008-11-14')
    await readTerms()
    await button('Accepter').trigger('click')
    await submit()
    expect(fetchMock).not.toHaveBeenCalled()

    vi.setSystemTime(new Date('2026-11-14T00:01:00Z'))
    await submit()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await flushPromises()
  } finally {
    vi.useRealTimers()
  }
})

it.each([
  ['BIRTH_DATE_REQUIRED', 403, 'birthDate', 'au moins 18 ans'],
  ['ADULT_REQUIRED', 403, 'birthDate', 'au moins 18 ans'],
])('focuses the field rejected by the API (%s)', async (code, status, name, message) => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(Response.json({ code }, { status })),
  )
  const { wrapper, button, input, readTerms, fillForm, submit } = await openRegistration()
  await fillForm()
  await readTerms()
  await button('Accepter').trigger('click')
  await submit()
  await flushPromises()
  expect(input(name).attributes('aria-invalid')).toBe('true')
  expect(wrapper.text()).toContain(message)
  expect(document.activeElement).toBe(input(name).element)
})

it.each([
  ['2008-11-14', true],
  ['2008-11-15', false],
  ['2027-01-01', false],
  ['2001-02-29', false],
  ['', false],
])('checks the exact age boundary and invalid dates (%s)', async (date, canSubmit) => {
  vi.setSystemTime(new Date('2026-11-14T12:00:00Z'))
  try {
    const reply = deferred<Response>()
    const fetchMock = vi.fn<typeof fetch>().mockReturnValue(reply.promise)
    vi.stubGlobal('fetch', fetchMock)
    const { wrapper, button, input, readTerms, fillForm, submit } = await openRegistration()
    await fillForm()
    await input('birthDate').setValue(date)
    await readTerms()
    await button('Accepter').trigger('click')
    await submit()
    expect(fetchMock).toHaveBeenCalledTimes(canSubmit ? 1 : 0)
    if (date === '2008-11-15') {
      expect(wrapper.text().match(/au moins 18 ans/g)).toHaveLength(1)
      const errorId = input('birthDate').attributes('aria-describedby')
      expect(wrapper.get(`[id="${errorId}"]`).text()).toBe(
        'Erreur : Vous devez avoir au moins 18 ans.',
      )
    }
    if (canSubmit) {
      expect(wrapper.text()).not.toContain('Erreur : Vous devez avoir au moins 18 ans.')
      reply.resolve(Response.json({}, { status: 503 }))
      await flushPromises()
    }
  } finally {
    vi.useRealTimers()
  }
})

it('shows all required-field errors in one submission and focuses the first input', async () => {
  const fetchMock = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', fetchMock)
  const { submitButton, wrapper, input, submit } = await openRegistration()
  expect(wrapper.get('form').attributes('novalidate')).toBeDefined()
  const birthDateHelpId = input('birthDate').attributes('aria-describedby')
  expect(wrapper.get(`[id="${birthDateHelpId}"]`).text()).toBe(
    '18 ans minimum. Votre date de naissance est contrôlée par Epolia et n’est jamais affichée.',
  )
  expect(submitButton().element.disabled).toBe(false)
  await submit()

  for (const name of ['firstName', 'lastName', 'birthDate', 'password', 'termsAccepted']) {
    expect(input(name).attributes('aria-invalid')).toBe('true')
    const errorId = input(name).attributes('aria-describedby')
    expect(wrapper.get(`[id="${errorId}"]`).text()).toContain('Erreur :')
  }
  expect(wrapper.text()).toContain('Acceptez les conditions pour continuer.')
  expect(document.activeElement).toBe(input('firstName').element)
  expect(fetchMock).not.toHaveBeenCalled()

  await input('firstName').setValue('Camille')
  expect(input('firstName').attributes('aria-invalid')).toBeUndefined()
  expect(input('lastName').attributes('aria-invalid')).toBe('true')
})

it('shows age and password errors together', async () => {
  const fetchMock = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', fetchMock)
  const { wrapper, button, input, readTerms, fillForm, submit } = await openRegistration()
  await fillForm()
  await input('birthDate').setValue(new Date().toISOString().slice(0, 10))
  await input('password').setValue('123456')
  await readTerms()
  await button('Accepter').trigger('click')
  await submit()

  expect(
    wrapper.findAll('input[aria-invalid="true"]').map((field) => field.attributes('name')),
  ).toEqual(['birthDate', 'password'])
  expect(document.activeElement).toBe(input('birthDate').element)
  expect(wrapper.get('[role="alert"]').text()).toBe('')
  expect(fetchMock).not.toHaveBeenCalled()
})

it('rejects an invalid email before submitting', async () => {
  const fetchMock = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', fetchMock)
  const { button, input, submit } = await openAddress()
  await input('email').setValue('adresse-invalide')
  await submit()
  expect(input('email').attributes('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(input('email').element)
  await button('J’ai déjà un code').trigger('click')
  expect(fetchMock).not.toHaveBeenCalled()
})

it('shows only the field error for a short password and submits at eight characters', async () => {
  const reply = deferred<Response>()
  const fetchMock = vi.fn<typeof fetch>().mockReturnValue(reply.promise)
  vi.stubGlobal('fetch', fetchMock)
  const { wrapper, button, input, readTerms, fillForm, submit } = await openRegistration()
  await fillForm()
  await input('password').setValue('abcdefg')
  await readTerms()
  await button('Accepter').trigger('click')
  await submit()

  const password = input('password')
  expect(fetchMock).not.toHaveBeenCalled()
  expect(password.attributes('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(password.element)
  const errorId = password.attributes('aria-describedby')
  expect(wrapper.get(`[id="${errorId}"]`).text()).toBe(
    'Erreur : Choisissez un mot de passe d’au moins 8 caractères.',
  )
  expect(wrapper.text()).not.toContain('8 caractères minimum.')
  expect(wrapper.text()).not.toContain('Création du compte non confirmée')

  await password.setValue('abcdefgh')
  expect(password.attributes('aria-invalid')).toBeUndefined()
  await submit()
  expect(fetchMock).toHaveBeenCalledTimes(1)
  reply.resolve(Response.json({}, { status: 503 }))
  await flushPromises()
})

it('keeps the verified session after registration even if the account cannot be read again', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (url) => {
      if (new URL(String(url)).pathname === '/api/auth/me') throw new TypeError('offline')
      return Response.json(
        {
          user: { ...currentUser(AccountRoleEnum.Customer), status: 'ACTIVE' },
          accessToken: 'test-token',
        },
        { status: 201 },
      )
    }),
  )
  const { router, wrapper, button, readTerms, fillForm, submit } = await openRegistration(
    AccountRoleEnum.Customer,
  )
  await fillForm()
  await readTerms()
  await button('Accepter').trigger('click')
  await submit()

  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
  expect(wrapper.find('input[name="code"]').exists()).toBe(false)
})

it.each([
  [AccountRoleEnum.Student, 'Proposez vos services', 'Créer un compte particulier'],
  [AccountRoleEnum.Customer, 'Créez votre compte', 'Proposer mes services sur Epolia'],
])('shows the %s screen and states that marked fields are required', async (role, title, link) => {
  const { wrapper } = await openAddress(role)
  expect(wrapper.text()).toContain(title)
  expect(wrapper.text()).toContain('Tous les champs marqués d’un * sont obligatoires.')
  expect(wrapper.text()).toContain(link)
  expect(wrapper.text().includes('Réservé aux étudiants majeurs')).toBe(
    role === AccountRoleEnum.Student,
  )
  for (const label of wrapper.findAll('label').filter((item) => item.text().length > 0)) {
    expect(label.text()).toContain('*')
  }
})

it.each([AccountRoleEnum.Customer, AccountRoleEnum.Student])(
  'waits for address confirmation without storing secrets or double posting (%s)',
  async (role) => {
    const sent = deferred<Response>()
    const verified = deferred<Response>()
    const requests = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(sent.promise)
      .mockReturnValueOnce(verified.promise)
    vi.stubGlobal('fetch', requests)
    const { router, wrapper, input, submit, submitButton, fillForm } = await openAddress(role)
    expect(wrapper.findAll('input').map((field) => field.attributes('name'))).toEqual(['email'])
    expect(wrapper.text()).toContain('24 h après la dernière demande de code')
    await input('email').setValue('Camille@EXAMPLE.fr')
    await submit()
    await submit()
    expect(submitButton().attributes('aria-busy')).toBe('true')
    expect(requests).toHaveBeenCalledTimes(1)
    sent.resolve(accepted())
    await flushPromises()
    expect(wrapper.findAll('input').map((field) => field.attributes('name'))).toEqual(['code'])
    expect(document.activeElement).toBe(input('code').element)
    expect(wrapper.text()).toContain('10 minutes')
    expect(wrapper.text()).not.toContain('Un compte existe')
    await input('code').setValue('012')
    await submit()
    expect(requests).toHaveBeenCalledTimes(1)
    await input('code').setValue('012 345')
    await submit()
    await submit()
    expect(requests).toHaveBeenCalledTimes(2)
    expect(
      requests.mock.calls.map(([url, init]) => [
        new URL(String(url)).pathname,
        init?.method,
        JSON.parse(String(init?.body)),
      ]),
    ).toEqual([
      ['/api/auth/registration/request', 'POST', { email }],
      ['/api/auth/registration/verify', 'POST', { email, code: '012345' }],
    ])
    verified.resolve(Response.json(approved))
    await flushPromises()
    expect(document.activeElement).toBe(input('firstName').element)
    expect(wrapper.find('input[name=email]').exists()).toBe(false)
    expect(wrapper.text()).toContain(email)
    expect(wrapper.text()).toContain('30 minutes')
    await fillForm()
    expect(router.currentRoute.value.fullPath).toBe('/inscription?role=' + role)
    expect(sessionStorage.length).toBe(0)
    expect(localStorage.length).toBe(0)
    await wrapper.get('header button').trigger('click')
    expect(document.activeElement).toBe(input('email').element)
    expect(wrapper.find('input[name=password]').exists()).toBe(false)
  },
)

it('lets someone resume on another device and recover a confirmed existing account', async () => {
  const requests = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ next: 'LOGIN' }))
  vi.stubGlobal('fetch', requests)
  const contact = '00000000-0000-4000-8000-000000000001'
  const { router, wrapper, button, input, submit } = await openAddress(
    AccountRoleEnum.Customer,
    contact,
  )
  await input('email').setValue(email)
  await button('J’ai déjà un code').trigger('click')
  expect(requests).not.toHaveBeenCalled()
  await input('code').setValue('123456')
  await submit()
  await flushPromises()
  expect(requests).toHaveBeenCalledTimes(1)
  expect(wrapper.text()).toContain('Retrouvez votre compte')
  expect(wrapper.find('input').exists()).toBe(false)
  expect(document.activeElement).toBe(wrapper.get('section').element)
  expect(wrapper.get('a[href^="/connexion"]').attributes('href')).toContain(contact)
  await wrapper.get('a[href^="/mot-de-passe-oublie"]').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('forgot-password'))
  expect(router.currentRoute.value.query).toEqual({ contact })
  expect(input('email').element.value).toBe(email)
  expect(sessionStorage.length).toBe(0)
  await wrapper.get('header button').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(router.currentRoute.value.query).toEqual({ contact })
})

it('ignores a late confirmation after an address correction', async () => {
  const verification = deferred<Response>()
  const requests = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(accepted())
    .mockReturnValueOnce(verification.promise)
    .mockResolvedValueOnce(accepted())
  vi.stubGlobal('fetch', requests)
  const { wrapper, button, input, submit } = await openAddress()
  await input('email').setValue(email)
  await submit()
  await flushPromises()
  await input('code').setValue('123456')
  await submit()
  await button('Modifier l’adresse e-mail').trigger('click')
  expect(requests.mock.calls[1]?.[1]?.signal?.aborted).toBe(true)
  await input('email').setValue('other@example.fr')
  await submit()
  await flushPromises()
  verification.resolve(Response.json(approved))
  await flushPromises()
  expect(input('code').element.value).toBe('')
  expect(wrapper.text()).toContain('other@example.fr')
  expect(wrapper.find('input[name=password]').exists()).toBe(false)
})

it('focuses an available resend action after expiry while accepting another code', async () => {
  const requests = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({ code: 'EMAIL_VERIFICATION_CODE_EXPIRED' }, { status: 410 }),
    )
    .mockResolvedValueOnce(Response.json(approved))
  vi.stubGlobal('fetch', requests)
  const { button, input, submit } = await openAddress()
  await input('email').setValue(email)
  await button('J’ai déjà un code').trigger('click')
  await input('code').setValue('123456')
  await submit()
  await flushPromises()
  expect(document.activeElement).toBe(button('Renvoyer le code').element)
  expect(input('code').element.disabled).toBe(false)
  await input('code').setValue('654321')
  await submit()
  await flushPromises()
  expect(document.activeElement).toBe(input('firstName').element)
  expect(requests).toHaveBeenCalledTimes(2)
})

it('allows a new code after a minute and recovers after expiry', async () => {
  vi.useFakeTimers()
  try {
    const requests = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(accepted())
      .mockResolvedValueOnce(
        Response.json({ code: 'EMAIL_VERIFICATION_CODE_EXPIRED' }, { status: 410 }),
      )
      .mockResolvedValueOnce(accepted())
      .mockResolvedValueOnce(Response.json(approved))
    vi.stubGlobal('fetch', requests)
    const { wrapper, button, input, submit } = await openAddress()
    await input('email').setValue(email)
    await submit()
    await flushPromises()
    await input('code').setValue('123456')
    await submit()
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain(
      'Demandez un nouveau code pour continuer.',
    )
    expect(wrapper.get('form .sr-only[role="status"]').text()).toContain('à la fin du décompte')
    expect(document.activeElement).toBe(input('code').element)
    await vi.advanceTimersByTimeAsync(59_000)
    expect(button('Renvoyer le code dans 0:01').element.disabled).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    await button('Renvoyer le code').trigger('click')
    await flushPromises()
    expect(input('code').element.value).toBe('')
    expect(document.activeElement).toBe(input('code').element)
    expect(requests).toHaveBeenCalledTimes(3)
    await input('code').setValue('321098')
    await submit()
    await flushPromises()
    await input('password').setValue('private-password')
    await button('Lire les conditions générales d’utilisation').trigger('click')
    expect(wrapper.text()).toContain('CGU à compléter')
    await vi.advanceTimersByTimeAsync(30 * 60_000)
    expect(wrapper.text()).toContain('Confirmez de nouveau')
    expect(wrapper.text()).not.toContain('CGU à compléter')
    expect(document.activeElement).toBe(input('email').element)
    expect(wrapper.find('input[name=password]').exists()).toBe(false)
    expect(requests).toHaveBeenCalledTimes(4)
  } finally {
    vi.useRealTimers()
  }
})

it.each([
  [400, 'VALIDATION_ERROR', 'Vérifiez les informations saisies'],
  [429, 'EMAIL_VERIFICATION_RATE_LIMITED', 'Veuillez patienter avant de demander un nouveau code.'],
  [429, 'RATE_LIMITED', 'Veuillez patienter avant de réessayer.'],
  [503, 'EMAIL_SEND_FAILED', 'L’envoi de l’e-mail est indisponible'],
])('allows a retry after a refused request (%s %s)', async (status, code, message) => {
  const requests = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ code, message: 'internal' }, { status }))
    .mockResolvedValueOnce(accepted())
  vi.stubGlobal('fetch', requests)
  const { wrapper, input, submit } = await openAddress()
  await input('email').setValue(email)
  await submit()
  await flushPromises()
  expect(wrapper.get('[role=alert]').text()).toContain(message)
  expect(wrapper.text()).not.toContain('internal')
  expect(document.activeElement).toBe(input('email').element)
  await submit()
  await flushPromises()
  expect(input('code').element.value).toBe('')
})

it.each([
  [
    400,
    { code: 'EMAIL_VERIFICATION_CODE_INVALID' },
    'Vérifiez le code saisi ou demandez un nouveau code.',
  ],
  [429, { code: 'RATE_LIMITED' }, 'Veuillez patienter avant de réessayer.'],
  [200, { next: 'REGISTER', registrationToken: ' ' }, 'Vérification non confirmée.'],
  [200, { ...approved, registrationToken: 'A'.repeat(42) }, 'Vérification non confirmée.'],
  [200, { ...approved, registrationToken: 'A'.repeat(42) + '+' }, 'Vérification non confirmée.'],
  [200, { next: 'UNKNOWN' }, 'Vérification non confirmée.'],
])(
  'never unlocks the form on a failed or incomplete verification (%s %j)',
  async (status, body, message) => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(body, { status })),
    )
    const { wrapper, input, button, submit } = await openAddress()
    await input('email').setValue(email)
    await button('J’ai déjà un code').trigger('click')
    await input('code').setValue('000123')
    await submit()
    await flushPromises()
    expect(wrapper.text()).toContain(message)
    expect(document.activeElement).toBe(input('code').element)
    expect(wrapper.find('input[name=password]').exists()).toBe(false)
    if (status === 400) expect(input('code').attributes('aria-invalid')).toBe('true')
  },
)

it('returns to the address if the proof was refused, without retaining credentials', async () => {
  const requests = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({ code: 'REGISTRATION_VERIFICATION_REQUIRED' }, { status: 400 }),
    )
    .mockResolvedValueOnce(Response.json({ ...approved, registrationToken: 'B'.repeat(43) }))
  vi.stubGlobal('fetch', requests)
  const { wrapper, input, button, fillForm, readTerms, submit } = await openRegistration()
  await fillForm()
  await readTerms()
  await button('Accepter').trigger('click')
  await submit()
  await flushPromises()
  expect(wrapper.get('[role=alert]').text()).toContain('Confirmez de nouveau')
  expect(input('email').element.value).toBe(email)
  await button('J’ai déjà un code').trigger('click')
  await input('code').setValue('123456')
  await submit()
  await flushPromises()
  expect(input('password').element.value).toBe('')
  expect(input('termsAccepted').element.checked).toBe(false)
})

const correction = 'Vérifiez les informations saisies, puis réessayez.'
const unconfirmed = 'Création du compte non confirmée. Réessayez dans quelques instants.'

it.each([
  [400, 'VALIDATION_ERROR', correction],
  [409, 'EMAIL_ALREADY_USED', correction],
  [201, 'unexpected response', unconfirmed],
  [0, 'offline', unconfirmed],
] as const)('keeps the same form available after %s %s', async (status, code, message) => {
  const request = vi.fn<typeof fetch>()
  if (!status) request.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  else request.mockResolvedValueOnce(Response.json({ code, message: 'internal' }, { status }))
  const role = AccountRoleEnum.Customer
  request
    .mockResolvedValueOnce(
      Response.json(
        { user: { ...currentUser(role), status: 'ACTIVE' }, accessToken: 'test-token' },
        { status: 201 },
      ),
    )
    .mockImplementation(async () => Response.json({ items: [], nextCursor: null }))
  vi.stubGlobal('fetch', request)
  const { router, wrapper, input, button, fillForm, readTerms, submit, submitButton } =
    await openRegistration(role)
  await fillForm()
  await readTerms()
  await button('Accepter').trigger('click')
  await submit()
  await flushPromises()
  const alert = wrapper.get('[role=alert]')
  expect(alert.text()).toBe(message)
  expect(alert.element.nextElementSibling).toBe(submitButton().element)
  expect(document.activeElement).toBe(alert.element)
  expect(wrapper.text()).not.toContain('Votre compte est créé')
  expect(wrapper.text()).not.toContain('internal')
  expect(wrapper.text()).toContain(email)
  expect(input('firstName').element.value).toBe('Camille')
  expect(input('termsAccepted').element.checked).toBe(true)
  expect(submitButton().element.disabled).toBe(false)
  expect(wrapper.find('a[href="/connexion"]').exists()).toBe(true)
  expect(wrapper.find('a[href="/mot-de-passe-oublie"]').exists()).toBe(true)
  expect(sessionStorage.length).toBe(0)

  await input('firstName').setValue('Lou')
  await submit()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
  expect(JSON.parse(String(request.mock.calls[1]?.[1]?.body)).firstName).toBe('Lou')
})

it.each(['offline', '503', '429', 'created'])(
  'checks the expiry after a delayed registration result (%s)',
  async (result) => {
    vi.useFakeTimers()
    try {
      const reply = deferred<Response>()
      const requests = vi
        .fn<typeof fetch>()
        .mockImplementationOnce(async () => {
          const response = await reply.promise
          if (result === 'offline') throw new TypeError('Failed to fetch')
          return response
        })
        .mockResolvedValue(Response.json({ items: [], nextCursor: null }))
      vi.stubGlobal('fetch', requests)
      const role = AccountRoleEnum.Customer
      const { wrapper, router, button, input, submit, fillForm, readTerms } =
        await openRegistration(role)
      await fillForm()
      await readTerms()
      await button('Accepter').trigger('click')
      await vi.advanceTimersByTimeAsync(30 * 60_000 - 1000)
      await submit()
      await vi.advanceTimersByTimeAsync(2000)
      expect(input('password').element.disabled).toBe(true)
      if (result === 'created') {
        reply.resolve(
          Response.json(
            { user: { ...currentUser(role), status: 'ACTIVE' }, accessToken: 'test-token' },
            { status: 201 },
          ),
        )
        await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
        expect(sessionStorage.getItem('epolia.access-token')).toBe('test-token')
      } else {
        reply.resolve(
          Response.json(
            { code: result === '429' ? 'RATE_LIMITED' : 'REGISTRATION_TERMS_UNAVAILABLE' },
            { status: result === '429' ? 429 : 503 },
          ),
        )
        await flushPromises()
        expect(wrapper.find('input[name=password]').exists()).toBe(false)
        expect(document.activeElement).toBe(input('email').element)
        expect(wrapper.get('[role=alert]').text()).toContain('Confirmez de nouveau')
        if (result === 'offline')
          expect(wrapper.text()).toContain('Création du compte non confirmée.')
        expect(sessionStorage.length).toBe(0)
      }
    } finally {
      vi.useRealTimers()
    }
  },
)
