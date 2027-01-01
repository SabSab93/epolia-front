import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { readAccessToken } from '@/domains/auth/stores/sessionStorage'
import StudentEducationForm from '@/domains/studies/components/StudentEducationForm.vue'
import type {
  IEducationActionsDto,
  IEducationDto,
} from '@/domains/studies/models/dtos/education.dto'
import type {
  CertificateValidityStatusTypes,
  IStudentVerificationDto,
  StudentVerificationStatusTypes,
} from '@/domains/verification/models/dtos/studentVerification.dto'
import { createAppRouter } from '@/router'
import BaseSelect from '@/shared/components/BaseSelect.vue'
import BaseUpload from '@/shared/components/BaseUpload.vue'
import { deferred } from '@/tests/deferred'

vi.mock('@/domains/auth/stores/sessionStorage', () => ({
  readAccessToken: vi.fn(),
  writeAccessToken: vi.fn(),
}))

enableAutoUnmount(afterEach)
afterEach(() => {
  sessionStorage.clear()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

const dates = {
  validFrom: '2026-09-01',
  validUntil: '2027-08-31',
  reminderOn: '2027-07-31',
  renewalDeadline: '2027-09-30',
}
const rejectionReason = 'L’année universitaire est illisible.'
const education: IEducationDto = {
  id: 'formation-existante',
  title: 'Formation fictive',
  school: 'Établissement fictif',
  level: null,
  startDate: '2026-09-01',
  endDate: null,
  studyFieldId: null,
  catalogOfferId: null,
  catalogCampusId: null,
  source: 'MANUAL',
}

function documentFor(status: StudentVerificationStatusTypes): IStudentVerificationDto {
  return {
    ...dates,
    status,
    id: 'document-' + status,
    scanStatus: 'CLEAN',
    rejectionReason: status === 'REJECTED' ? rejectionReason : null,
    educationId: 'formation-fictive',
    replacedOn: null,
    createdAt: '2026-12-01T10:00:00Z',
    reviewedAt: status === 'PENDING' ? null : '2026-12-03T10:00:00Z',
  }
}

async function openDashboard(
  history: IStudentVerificationDto[],
  {
    role = 'STUDENT',
    entry = 'student-dashboard',
    educations = [],
    pendingStatusResponse,
    pendingOnSubmit = false,
    actions,
    validityStatus = 'VALID',
    failUpload = false,
    unchanged = false,
  }: {
    role?: 'STUDENT' | 'CUSTOMER'
    entry?:
      | 'student-dashboard'
      | 'student-profile'
      | 'student-verification-status'
      | 'student-edit-studies'
      | 'student-change-education'
      | 'student-deposit'
      | 'student-studies'
      | 'student-verification'
      | 'login'
    educations?: IEducationDto[]
    pendingStatusResponse?: Promise<void>
    pendingOnSubmit?: boolean
    actions?: IEducationActionsDto
    validityStatus?: CertificateValidityStatusTypes
    failUpload?: boolean
    unchanged?: boolean
  } = {},
) {
  vi.mocked(readAccessToken).mockResolvedValue(entry === 'login' ? null : 'session-fictive')
  const prepare = vi.fn()
  const submit = vi.fn()
  const user = { id: 'test', email: 'test@example.test', emailVerified: true, roles: [role] }
  const request = vi.fn<typeof fetch>(async (input, options) => {
    const url = new URL(String(input))
    switch (url.pathname) {
      case '/api/student-profiles':
        return Response.json({ items: [], nextCursor: null })
      case '/api/auth/me':
        return Response.json(user)
      case '/api/auth/login':
        return Response.json({
          user: { ...user, status: 'ACTIVE' },
          accessToken: 'session-fictive',
        })
      case '/api/student-profiles/me':
        return Response.json({ description: null, travelRadiusKm: null })
      case '/api/user-profiles/me':
        return Response.json({ userId: user.id, firstName: 'Alex', lastName: null, city: null })
      case '/api/student-service-prices/me':
      case '/api/student-availabilities/me':
        return Response.json([])
      case '/api/student-service-selection/me':
        return Response.json({
          revision: '0',
          domainId: null,
          domains: [],
          eligible: [],
          selected: [],
        })
      case '/api/student-educations/me':
        return Response.json(educations)
      case '/api/student-educations/current':
        educations[0]!.editLock = 'VERIFIED'
        return Response.json({ code: 'STUDENT_EDUCATION_LOCKED' }, { status: 409 })
      case '/api/student-educations/current/replacement':
        if (unchanged)
          return Response.json({ code: 'STUDENT_EDUCATION_UNCHANGED' }, { status: 409 })
        return Response.json({
          id: 'draft',
          title: replacement.title,
          school: replacement.school,
          services: replacement.services,
        })
      case '/api/student-verifications/prepare':
        prepare(options?.method, options?.body)
        return Response.json({ status: 'ready' })
      case '/api/student-verifications/me':
        if (history[0]?.status === 'PENDING' && pendingStatusResponse) {
          await pendingStatusResponse
        }
        return Response.json({
          education: actions,
          currentStatus: history[0]?.status ?? null,
          history,
          coverage: {
            ...dates,
            allowsPublicProfile: validityStatus === 'GRACE_PERIOD',
            validityStatus,
          },
        })
      case '/api/student-verifications': {
        submit(options?.method, url.searchParams.get('educationId'), options?.body)
        const document = {
          ...documentFor('PENDING'),
          educationId: url.searchParams.get('educationId'),
        }
        if (failUpload)
          return Response.json({ code: 'STUDENT_DOCUMENT_STORAGE_UNAVAILABLE' }, { status: 503 })
        if (actions && document.educationId === 'draft') {
          actions = { ...actions, id: 'draft', changing: true, canChange: false }
        }
        history.unshift(document)
        if (pendingOnSubmit) {
          return Response.json({ code: 'STUDENT_VERIFICATION_ALREADY_PENDING' }, { status: 409 })
        }
        return Response.json(document, { status: 201 })
      }
      default:
        throw new Error('URL inattendue : ' + url.pathname)
    }
  })
  vi.stubGlobal('fetch', request)

  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push({ name: entry })
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  function button(label: string) {
    return wrapper.findAll('button').find((control) => control.text() === label)!
  }
  async function openStatus() {
    await vi.waitFor(() =>
      expect(wrapper.find('a[href="/compte/justificatif"]').exists()).toBe(true),
    )
    await wrapper.get('a[href="/compte/justificatif"]').trigger('click')
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe('student-verification-status'),
    )
  }
  async function fillDeposit({ needsEducation = false } = {}) {
    const file = new File(['%PDF'], 'certificat-fictif.pdf', { type: 'application/pdf' })
    wrapper.getComponent(BaseUpload).vm.$emit('select', file)
    await wrapper.get<HTMLInputElement>('input[name="validFrom"]').setValue('2099-09-01')
    expect(wrapper.get<HTMLButtonElement>('button[type="submit"]').element.disabled).toBe(true)
    await wrapper.get<HTMLInputElement>('input[name="validUntil"]').setValue('2099-09-30')
    if (!needsEducation) {
      await vi.waitFor(() =>
        expect(wrapper.text()).toContain('Vous pouvez maintenant confirmer l’envoi.'),
      )
    }
    return file
  }
  return { wrapper, router, prepare, submit, request, openStatus, button, fillDeposit }
}

it('dépose un premier justificatif après Études et poursuit vers le choix des prestations', async () => {
  const history: IStudentVerificationDto[] = []
  const { wrapper, router, prepare, submit, fillDeposit, openStatus } = await openDashboard(
    history,
    {
      entry: 'student-studies',
      educations: [{ ...education, id: 'autre-formation' }, education],
    },
  )
  await vi.waitFor(() => expect(wrapper.findComponent(StudentEducationForm).exists()).toBe(true))
  expect(prepare).not.toHaveBeenCalled()
  wrapper.getComponent(StudentEducationForm).vm.$emit('saved', education)
  await vi.waitFor(() => expect(wrapper.findComponent(BaseUpload).exists()).toBe(true))
  expect(router.currentRoute.value.name).toBe('student-verification')
  await vi.waitFor(() => expect(prepare).toHaveBeenCalledExactlyOnceWith('POST', undefined))
  expect(submit).not.toHaveBeenCalled()
  expect(wrapper.findAll('h1').map((heading) => heading.text())).toEqual([
    "Votre justificatif d'étudiant",
  ])
  expect(wrapper.findAll('[aria-label="Progression du parcours étudiant"]')).toHaveLength(1)

  const file = await fillDeposit()
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-services'), {
    timeout: 3000,
  })
  expect(submit).toHaveBeenCalledExactlyOnceWith('POST', education.id, file)

  await router.push({ name: 'student-dashboard' })
  await openStatus()
  await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Justificatif envoyé !'))
})

it('laisse reprendre les étapes sans renvoyer un justificatif déjà déposé', async () => {
  const { wrapper, router, prepare, submit, button } = await openDashboard(
    [documentFor('PENDING')],
    {
      entry: 'student-verification',
    },
  )
  await vi.waitFor(() => expect(wrapper.text()).toContain('Vous avez déjà déposé un justificatif.'))
  expect(wrapper.findComponent(BaseUpload).exists()).toBe(false)
  await button('Continuer').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-services'))
  expect(prepare).not.toHaveBeenCalled()
  expect(submit).not.toHaveBeenCalled()
})

it('keeps the document local unless the student submits it explicitly', async () => {
  const { wrapper, router, submit, fillDeposit, button } = await openDashboard([], {
    entry: 'student-verification',
    educations: [education],
  })
  await vi.waitFor(() => expect(wrapper.findComponent(BaseUpload).exists()).toBe(true))
  expect(button('Enregistrer et finir plus tard')).toBeUndefined()
  await fillDeposit()
  expect(button('Enregistrer et finir plus tard')).toBeUndefined()
  expect(wrapper.text()).not.toContain('Ces informations ne sont pas encore enregistrées.')
  for (const choice of ['Rester', 'Quitter sans enregistrer']) {
    await wrapper.get('a[aria-label="Retour à Vos études"]').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeTruthy())
    const actions = document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')
    Array.from(actions)
      .find((action) => action.textContent?.trim() === choice)!
      .click()
    await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).toBeNull())
    if (choice === 'Rester') {
      expect(router.currentRoute.value.name).toBe('student-verification')
      expect(wrapper.text()).toContain('certificat-fictif.pdf')
    }
  }
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-studies'))
  expect(button('Enregistrer et finir plus tard')).toBeDefined()
  expect(submit).not.toHaveBeenCalled()
})

it('keeps the offline warning without offering to save an unsent document', async () => {
  const { wrapper, button, submit } = await openDashboard([], {
    entry: 'student-verification',
    educations: [education],
  })
  await vi.waitFor(() => expect(wrapper.findComponent(BaseUpload).exists()).toBe(true))
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  try {
    window.dispatchEvent(new Event('offline'))
    await wrapper.get('input[name="validFrom"]').setValue('2099-09-01')
    const warning = wrapper.findAll('p').find((item) => item.text() === 'Vous êtes hors connexion')
    expect(warning?.isVisible()).toBe(true)
    expect(button('Enregistrer et finir plus tard')).toBeUndefined()
    expect(submit).not.toHaveBeenCalled()
  } finally {
    online.mockRestore()
  }
})

it('relit la demande si un premier dépôt a été effectué entre-temps', async () => {
  const { wrapper, router, submit, fillDeposit, button } = await openDashboard([], {
    entry: 'student-verification',
    educations: [education],
    pendingOnSubmit: true,
  })
  await vi.waitFor(() => expect(wrapper.findComponent(BaseUpload).exists()).toBe(true))
  const file = await fillDeposit()
  await wrapper.get('form').trigger('submit')

  await vi.waitFor(() => expect(wrapper.text()).toContain('Vous avez déjà déposé un justificatif.'))
  expect(wrapper.findComponent(BaseUpload).exists()).toBe(false)
  expect(submit).toHaveBeenCalledExactlyOnceWith('POST', education.id, file)
  expect(wrapper.find('a[href="/compte/justificatif"]').exists()).toBe(false)
  expect(button('Enregistrer et finir plus tard')).toBeUndefined()
  await button('Continuer').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-services'))
  expect(submit).toHaveBeenCalledTimes(1)
  await button('Enregistrer et finir plus tard').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-dashboard'))
  await vi.waitFor(() => expect(wrapper.find('a[href="/compte/justificatif"]').exists()).toBe(true))
  await wrapper.get('a[href="/compte/justificatif"]').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-verification-status'))
  await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Justificatif envoyé !'))
})

it('demande de repasser par Études si plusieurs formations existent sans sélection', async () => {
  const { wrapper, router, submit } = await openDashboard([], {
    entry: 'student-verification',
    educations: [{ ...education, id: 'autre-formation' }, education],
  })
  await vi.waitFor(() =>
    expect(wrapper.text()).toContain(
      'Revenez à l’étape Études pour choisir la formation concernée.',
    ),
  )
  expect(wrapper.findComponent(BaseUpload).exists()).toBe(false)
  await wrapper.get('a[aria-label="Retour à Vos études"]').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-studies'))
  expect(submit).not.toHaveBeenCalled()
})

it('affiche la date acceptée dans le fuseau du contrat et ramène au tableau de bord', async () => {
  const { wrapper, router, submit, openStatus } = await openDashboard([documentFor('APPROVED')])
  await openStatus()
  await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Justificatif accepté'))
  expect(wrapper.get('time').text()).toBe('31 août 2027')
  expect(wrapper.get('time').attributes('datetime')).toBe('2027-08-31')
  expect(document.activeElement).toBe(wrapper.get('h1').element)
  await wrapper.get('button').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-dashboard'))
  expect(submit).not.toHaveBeenCalled()
})

it('revient au tableau de bord avec le statut en cours après un redépôt réussi', async () => {
  const previous = documentFor('REJECTED')
  const history = [previous]
  const pendingStatus = deferred<void>()
  const { wrapper, router, prepare, submit, openStatus, button, fillDeposit } = await openDashboard(
    history,
    { pendingStatusResponse: pendingStatus.promise },
  )
  await openStatus()
  await vi.waitFor(() => expect(wrapper.text()).toContain(rejectionReason))
  expect(prepare).not.toHaveBeenCalled()
  await button('Envoyer un nouveau document').trigger('click')
  await vi.waitFor(() => expect(prepare).toHaveBeenCalledExactlyOnceWith('POST', undefined))
  expect(submit).not.toHaveBeenCalled()
  const file = await fillDeposit()
  await wrapper.get('form').trigger('submit')

  await vi.waitFor(() => {
    expect(router.currentRoute.value.name).toBe('student-dashboard')
    expect(wrapper.get('h1').text()).toBe('Tableau de bord')
    expect(document.activeElement).toBe(wrapper.get('h1').element)
  })
  const status = wrapper.get('[role="status"][aria-label="Statut du justificatif"]')
  expect(status.text()).toBe('')
  pendingStatus.resolve()
  await vi.waitFor(() => expect(status.text()).toBe('En cours de vérification'))
  expect(wrapper.get('[aria-label="Statut du justificatif"]').element).toBe(status.element)
  expect(wrapper.text()).not.toContain('Refusé')
  expect(submit).toHaveBeenCalledExactlyOnceWith('POST', previous.educationId, file)
  expect(history[1]).toBe(previous)

  await openStatus()
  await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Justificatif envoyé !'))
  expect(wrapper.get('h2').text()).toBe('Demandes précédentes')
  expect(previousRequests(wrapper)).toEqual([
    ['Refusé', 'Déposée le 1 décembre 2026', 'Motif : ' + rejectionReason],
  ])
  expect(wrapper.text()).toContain('Vous pourrez choisir de publier votre profil après validation.')
  expect(wrapper.text()).not.toContain('En attendant')
})

function previousRequests(wrapper: Awaited<ReturnType<typeof openDashboard>>['wrapper']) {
  return wrapper
    .findAll('section li')
    .map((item) => item.findAll('p').map((line) => line.text().replace(/\s+/g, ' ')))
}

it('hides previous requests when there are zero or one request', async () => {
  const empty = await openDashboard([], { entry: 'student-verification-status' })
  await vi.waitFor(() => expect(empty.wrapper.text()).toContain('Aucun justificatif déposé.'))
  expect(empty.wrapper.text()).not.toContain('Demandes précédentes')
  empty.wrapper.unmount()

  const single = await openDashboard([documentFor('REJECTED')], {
    entry: 'student-verification-status',
  })
  await vi.waitFor(() => expect(single.wrapper.text()).toContain(rejectionReason))
  expect(single.wrapper.text()).not.toContain('Demandes précédentes')
})

it('replaces older automatic reasons in both the current decision and the history', async () => {
  const automated = {
    ...documentFor('REJECTED'),
    scanStatus: 'DETECTED' as const,
    rejectionReason: 'Internal detail',
  }
  const { wrapper } = await openDashboard(
    [automated, { ...automated, id: 'older' }, { ...documentFor('REJECTED'), id: 'team' }],
    { entry: 'student-verification-status' },
  )
  const instruction =
    'Ce fichier ne peut pas être accepté. Choisissez un autre document sans rouvrir celui-ci.'
  await vi.waitFor(() => expect(wrapper.text()).toContain(instruction))
  expect(wrapper.text()).not.toContain('Internal detail')
  expect(wrapper.text().split(instruction)).toHaveLength(3)
  expect(previousRequests(wrapper)).toEqual([
    ['Refusé', 'Déposée le 1 décembre 2026', 'Motif : ' + instruction],
    ['Refusé', 'Déposée le 1 décembre 2026', 'Motif : ' + rejectionReason],
  ])
})

it('displays the public rejection with a neutral heading and no internal status', async () => {
  const instruction =
    'Ce fichier ne peut pas être accepté. Choisissez un autre document sans rouvrir celui-ci.'
  const refused = { ...documentFor('REJECTED'), scanStatus: null, rejectionReason: instruction }
  const { wrapper } = await openDashboard([refused, { ...refused, id: 'previous' }], {
    entry: 'student-verification-status',
  })
  await vi.waitFor(() => expect(wrapper.text()).toContain('Motif du refus'))
  expect(wrapper.text()).not.toContain('Motif indiqué par notre équipe')
  expect(wrapper.text().split(instruction)).toHaveLength(3)
  expect(previousRequests(wrapper)).toEqual([
    ['Refusé', 'Déposée le 1 décembre 2026', 'Motif : ' + instruction],
  ])
})

it('lists previous requests from newest to oldest', async () => {
  const { wrapper } = await openDashboard(
    [
      { ...documentFor('APPROVED'), id: 'actuelle', createdAt: '2026-12-05T09:00:00Z' },
      // 23:30 UTC is already the next day in Paris.
      { ...documentFor('REJECTED'), id: 'recente', createdAt: '2026-11-30T23:30:00Z' },
      {
        ...documentFor('REJECTED'),
        id: 'ancienne',
        createdAt: '2026-10-01T08:00:00Z',
        rejectionReason: null,
      },
    ],
    { entry: 'student-verification-status' },
  )
  await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Justificatif accepté'))
  expect(wrapper.get('time').text()).toBe('31 août 2027')
  expect(wrapper.get('section').attributes('aria-labelledby')).toBe(
    wrapper.get('h2').attributes('id'),
  )
  expect(previousRequests(wrapper)).toEqual([
    ['Refusé', 'Déposée le 1 décembre 2026', 'Motif : ' + rejectionReason],
    ['Refusé', 'Déposée le 1 octobre 2026'],
  ])
})

it('shows a loading error instead of breaking on an unreadable deposit date', async () => {
  const { wrapper } = await openDashboard(
    [documentFor('PENDING'), { ...documentFor('REJECTED'), createdAt: 'pas une date' }],
    { entry: 'student-verification-status' },
  )
  await vi.waitFor(() =>
    expect(wrapper.text()).toContain(
      'Impossible de charger le statut de votre justificatif. Réessayez.',
    ),
  )
  expect(wrapper.text()).not.toContain('Demandes précédentes')
})

it('does not wake the scanner on login, the identity step, the dashboard or a status check', async () => {
  const { wrapper, router, openStatus, button, prepare } = await openDashboard(
    [documentFor('APPROVED')],
    {
      entry: 'login',
    },
  )
  await wrapper.get<HTMLInputElement>('input[name="email"]').setValue('test@example.test')
  await wrapper.get<HTMLInputElement>('input[name="password"]').setValue('mot-de-passe-fictif')
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(button('Reprendre')).toBeDefined())
  await button('Reprendre').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-identity'))
  await wrapper.get('a[href="/compte/tableau-de-bord"]').trigger('click')
  await openStatus()
  await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Justificatif accepté'))
  expect(prepare).not.toHaveBeenCalled()
})

it('permet de quitter un refus après lecture du motif ou abandon du redépôt', async () => {
  const { wrapper, router, submit, button } = await openDashboard([documentFor('REJECTED')], {
    entry: 'student-verification-status',
  })
  await vi.waitFor(() => expect(wrapper.text()).toContain(rejectionReason))
  await button('Envoyer un nouveau document').trigger('click')
  await button('Retour').trigger('click')
  expect(wrapper.text()).toContain(rejectionReason)
  await button('Retour au tableau de bord').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-dashboard'))
  expect(submit).not.toHaveBeenCalled()
})

it('utilise la nouvelle formation choisie quand la formation du refus a été supprimée', async () => {
  const previous = { ...documentFor('REJECTED'), educationId: null }
  const history = [previous]
  const { wrapper, router, submit, openStatus, button, fillDeposit } = await openDashboard(
    history,
    { educations: [education] },
  )
  await openStatus()
  await vi.waitFor(() => expect(wrapper.text()).toContain(rejectionReason))
  await button('Envoyer un nouveau document').trigger('click')
  await vi.waitFor(() => expect(wrapper.findComponent(BaseSelect).exists()).toBe(true))
  const file = await fillDeposit({ needsEducation: true })
  expect(wrapper.get<HTMLButtonElement>('button[type="submit"]').element.disabled).toBe(true)
  expect(wrapper.text()).not.toContain('Vous pouvez maintenant confirmer l’envoi.')
  wrapper.getComponent(BaseSelect).vm.$emit('update:modelValue', education.id)
  await vi.waitFor(() =>
    expect(wrapper.text()).toContain('Vous pouvez maintenant confirmer l’envoi.'),
  )
  expect(wrapper.get<HTMLButtonElement>('button[type="submit"]').element.disabled).toBe(false)
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-dashboard'))
  expect(submit).toHaveBeenCalledExactlyOnceWith('POST', education.id, file)
  expect(history[1]?.educationId).toBeNull()
})

it('revient au refus après l’ajout d’une formation depuis le parcours de redépôt', async () => {
  const educations: IEducationDto[] = []
  const { wrapper, router, openStatus, button } = await openDashboard(
    [{ ...documentFor('REJECTED'), educationId: null }],
    { educations },
  )
  await openStatus()
  await vi.waitFor(() => expect(wrapper.text()).toContain(rejectionReason))
  await button('Envoyer un nouveau document').trigger('click')
  await vi.waitFor(() => expect(wrapper.text()).toContain('Ajouter une formation'))
  await button('Ajouter une formation').trigger('click')
  await vi.waitFor(() => expect(wrapper.findComponent(StudentEducationForm).exists()).toBe(true))
  expect(router.currentRoute.value.name).toBe('student-edit-studies')
  expect(wrapper.text()).not.toContain('Étape 2 sur 6')

  educations.push(education)
  wrapper.getComponent(StudentEducationForm).vm.$emit('saved', education)
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-verification-status'))
  await vi.waitFor(() => expect(wrapper.text()).toContain(rejectionReason))
  await button('Envoyer un nouveau document').trigger('click')
  await vi.waitFor(() => expect(wrapper.findComponent(BaseSelect).exists()).toBe(true))
  expect(wrapper.getComponent(BaseSelect).props('options')).toEqual([
    { value: education.id, label: 'Formation fictive — Établissement fictif — 2026' },
  ])
})

it('redirects a customer to public results without requesting verification history', async () => {
  const { router, request, wrapper } = await openDashboard([], { role: 'CUSTOMER' })
  expect(router.currentRoute.value.name).toBe('home')
  await router.push({ name: 'student-verification-status' })
  expect(router.currentRoute.value.name).toBe('home')
  expect(wrapper.find('a[href="/compte/justificatif"]').exists()).toBe(false)
  expect(new Set(request.mock.calls.map(([url]) => new URL(String(url)).pathname))).toEqual(
    new Set(['/api/auth/me', '/api/student-profiles']),
  )
})

it.each([false, true])(
  'targets only the education shown next to the certificate (removed: %s)',
  async (removed) => {
    const educations = [{ ...education, id: 'other', title: 'Design' }, education]
    const { wrapper } = await openDashboard(
      [{ ...documentFor('APPROVED'), educationId: education.id }],
      { entry: 'student-profile', educations },
    )
    const link = () => wrapper.get('a[href^="/compte/modifier/studies"]')
    await vi.waitFor(() => expect(link().text()).toContain(education.title))
    if (removed) educations.pop()
    await link().trigger('click')
    if (removed) {
      await vi.waitFor(() =>
        expect(wrapper.text()).toContain('Impossible de charger vos formations'),
      )
      expect(wrapper.findComponent(StudentEducationForm).exists()).toBe(false)
    } else {
      await vi.waitFor(() =>
        expect(wrapper.getComponent(StudentEducationForm).props('education')?.id).toBe(
          education.id,
        ),
      )
    }
  },
)

it('sends a first certificate explicitly and returns to the profile without entering onboarding', async () => {
  const { wrapper, router, prepare, submit, fillDeposit } = await openDashboard([], {
    entry: 'student-profile',
    educations: [education],
  })
  await vi.waitFor(() => expect(wrapper.text()).toContain('Déposer mon justificatif'))
  expect(prepare).not.toHaveBeenCalled()
  await wrapper.get('a[href="/compte/justificatif/depot?from=profile"]').trigger('click')
  await vi.waitFor(() => expect(wrapper.findComponent(BaseUpload).exists()).toBe(true))
  await vi.waitFor(() => expect(prepare).toHaveBeenCalledExactlyOnceWith('POST', undefined))
  expect(wrapper.find('[aria-current="step"]').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('Continuer')
  const file = await fillDeposit()
  expect(submit).not.toHaveBeenCalled()
  expect(wrapper.get('button[type="submit"]').text()).toBe('Envoyer le justificatif')
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-profile'))
  expect(submit).toHaveBeenCalledExactlyOnceWith('POST', education.id, file)
  await vi.waitFor(() => expect(wrapper.text()).toContain('En cours de vérification'))
  await wrapper.get('a[href="/compte/justificatif?from=profile"]').trigger('click')
  await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Justificatif envoyé !'))
  await wrapper.get('header button').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-profile'))
})

it('links a missing education to the standalone study form and back to the deposit', async () => {
  const educations: IEducationDto[] = []
  const { wrapper, router, button, prepare, submit } = await openDashboard([], { educations })
  await vi.waitFor(() => expect(wrapper.text()).toContain('Déposer mon justificatif'))
  await wrapper.get('a[href="/compte/justificatif/depot"]').trigger('click')
  await vi.waitFor(() => expect(button('Ajouter une formation')).toBeDefined())
  await button('Ajouter une formation').trigger('click')
  await vi.waitFor(() => expect(wrapper.findComponent(StudentEducationForm).exists()).toBe(true))
  expect(wrapper.get('h1').text()).toBe('Études')
  expect(wrapper.find('[aria-current="step"]').exists()).toBe(false)
  expect(button('Enregistrer')).toBeDefined()
  expect(prepare).not.toHaveBeenCalled()
  educations.push(education)
  wrapper.getComponent(StudentEducationForm).vm.$emit('saved', education)
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-deposit'))
  await vi.waitFor(() => expect(wrapper.findComponent(BaseUpload).exists()).toBe(true))
  await vi.waitFor(() => expect(prepare).toHaveBeenCalledExactlyOnceWith('POST', undefined))
  expect(submit).not.toHaveBeenCalled()
})

const verified: IEducationActionsDto = {
  ...education,
  id: 'current',
  activeId: 'current',
  editLock: 'VERIFIED',
  changing: false,
  changed: false,
  canChange: true,
  canRenew: false,
  services: [],
}
const replacement: IEducationActionsDto = {
  ...verified,
  id: 'replacement',
  title: 'Licence mention lettres',
  changing: true,
  services: [
    {
      serviceReference: 142,
      label: 'Lecture critique',
      compatible: true,
      priceCents: 1800,
      pricingType: 'HOURLY',
    },
    {
      serviceReference: 128,
      label: 'Mise en page',
      compatible: false,
      priceCents: 2000,
      pricingType: 'FIXED',
    },
  ],
}
const accepted = { ...documentFor('APPROVED'), educationId: verified.id }
const refused = { ...documentFor('REJECTED'), educationId: replacement.id }

it('waits for the upload form before waking the scanner during a course change', async () => {
  const { wrapper, button, request, prepare, submit } = await openDashboard([accepted], {
    entry: 'student-edit-studies',
    educations: [verified],
    actions: verified,
  })
  await vi.waitFor(() => expect(button('Changer de formation')).toBeDefined())
  expect(wrapper.text()).toContain('Formation vérifiée')
  expect(wrapper.find('form').exists()).toBe(false)
  expect(document.activeElement).toBe(wrapper.get('h1').element)
  await button('Changer de formation').trigger('click')
  await vi.waitFor(() => expect(button('Continuer vers le justificatif')).toBeDefined())
  expect(document.activeElement).toBe(wrapper.get('h1').element)
  expect(wrapper.text()).toContain('Votre profil reste inchangé')
  expect(
    request.mock.calls.every(([, options]) => !options?.method || options.method === 'GET'),
  ).toBe(true)
  await button('Saisir ma formation manuellement').trigger('click')
  await button('Saisir le nom de ma formation').trigger('click')
  const [school, title] = wrapper.findAll('input[type="text"][required]')
  await school!.setValue(replacement.school)
  await title!.setValue(replacement.title)
  await wrapper.get('input[type="date"]').setValue(replacement.startDate)
  expect(prepare).not.toHaveBeenCalled()
  await button('Continuer vers le justificatif').trigger('click')
  await vi.waitFor(() => expect(wrapper.findComponent(BaseUpload).exists()).toBe(true))
  await vi.waitFor(() => expect(prepare).toHaveBeenCalledExactlyOnceWith('POST', undefined))
  expect(submit).not.toHaveBeenCalled()
})

it('reloads a stale edit as read-only when another session has submitted the course', async () => {
  const { wrapper, request } = await openDashboard([accepted], {
    entry: 'student-edit-studies',
    educations: [{ ...verified, editLock: null }],
    actions: verified,
  })
  await vi.waitFor(() => expect(wrapper.find('form').exists()).toBe(true))
  await wrapper.get('input[type=date]').setValue('2025-01-03')
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(wrapper.text()).toContain('Formation vérifiée'))
  expect(wrapper.find('form').exists()).toBe(false)
  expect(request.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(1)
})

it('keeps pending studies read-only without preventing the next onboarding step', async () => {
  const { wrapper, router, button, submit } = await openDashboard([documentFor('PENDING')], {
    entry: 'student-studies',
    educations: [{ ...education, editLock: 'PENDING' }],
  })
  await vi.waitFor(() => expect(button('Continuer')).toBeDefined())
  expect(wrapper.find('form').exists()).toBe(false)
  await button('Continuer').trigger('click')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-verification'))
  expect(submit).not.toHaveBeenCalled()
})

it('corrects the rejected course, keeps edits on back and sends a single file after confirmation', async () => {
  const { wrapper, button, fillDeposit, request, prepare, submit } = await openDashboard(
    [refused, accepted],
    {
      entry: 'student-verification-status',
      actions: replacement,
    },
  )
  await vi.waitFor(() => expect(button('Corriger ma formation')).toBeDefined())
  expect(wrapper.text()).toContain(rejectionReason)
  await button('Corriger ma formation').trigger('click')
  await vi.waitFor(() => expect(button('Continuer vers le justificatif')).toBeDefined())
  const start = () => wrapper.get<HTMLInputElement>('input[type=date]')
  expect(start().element.value).toBe(replacement.startDate)
  await start().setValue('2025-10-10')
  expect(prepare).not.toHaveBeenCalled()
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(wrapper.findComponent(BaseUpload).exists()).toBe(true))
  await vi.waitFor(() => expect(prepare).toHaveBeenCalledExactlyOnceWith('POST', undefined))
  expect(
    String(request.mock.calls.find(([, options]) => options?.method === 'PUT')?.[0]),
  ).toContain('/current/replacement')
  await button('Retour').trigger('click')
  await vi.waitFor(() => expect(start().element.value).toBe('2025-10-10'))
  expect(prepare).toHaveBeenCalledOnce()
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(wrapper.findComponent(BaseUpload).exists()).toBe(true))
  await vi.waitFor(() => expect(prepare).toHaveBeenCalledTimes(2))
  expect(prepare).toHaveBeenLastCalledWith('POST', undefined)
  const file = await fillDeposit()
  await wrapper.get('form').trigger('submit')
  expect(wrapper.get('h1').text()).toBe('Avant l’envoi')
  expect(wrapper.text()).toContain('Conservée')
  expect(wrapper.text()).toContain('Deviendra privée')
  expect(wrapper.text()).toContain('Après l’envoi, votre profil sera masqué.')
  expect(submit).not.toHaveBeenCalled()
  await button('Modifier ma demande').trigger('click')
  expect(wrapper.text()).toContain(file.name)
  await wrapper.get('form').trigger('submit')
  await button('Envoyer le justificatif').trigger('click')
  await vi.waitFor(() => expect(wrapper.text()).toContain('Notre équipe vérifie votre dossier'))
  expect(submit).toHaveBeenCalledExactlyOnceWith('POST', 'draft', file)
  expect(button('Corriger ma formation')).toBeUndefined()
})

it('keeps an unsuccessful upload on the deposit form and never announces success', async () => {
  const { wrapper, button, fillDeposit, prepare, submit } = await openDashboard([refused], {
    entry: 'student-verification-status',
    actions: replacement,
    failUpload: true,
  })
  await vi.waitFor(() => expect(button('Envoyer un nouveau document')).toBeDefined())
  expect(prepare).not.toHaveBeenCalled()
  await button('Envoyer un nouveau document').trigger('click')
  await vi.waitFor(() => expect(prepare).toHaveBeenCalledExactlyOnceWith('POST', undefined))
  const file = await fillDeposit()
  await wrapper.get('form').trigger('submit')
  await button('Envoyer le justificatif').trigger('click')
  await vi.waitFor(() =>
    expect(wrapper.text()).toContain('Le dépôt est temporairement indisponible'),
  )
  expect(wrapper.text()).toContain(file.name)
  expect(submit).toHaveBeenCalledExactlyOnceWith('POST', replacement.id, file)
  expect(wrapper.text()).not.toContain('Justificatif envoyé !')
})

it.each([true, false])(
  'keeps a correction available after retention with an earlier approval %s',
  async (prior) => {
    const { wrapper, button } = await openDashboard(prior ? [accepted] : [], {
      entry: 'student-deposit',
      actions: replacement,
    })
    await vi.waitFor(() => expect(button('Corriger ma formation')).toBeDefined())
    expect(wrapper.text()).toContain(replacement.title)
    expect(wrapper.text()).not.toContain('Motif du refus')
    expect(wrapper.text()).not.toContain('Justificatif accepté')
    expect(wrapper.findComponent(BaseUpload).exists()).toBe(false)
  },
)

it('shows the impact and opening date without publishing a future course', async () => {
  const { wrapper, button, request } = await openDashboard(
    [{ ...accepted, validFrom: '2099-12-01', validUntil: '2100-08-31' }],
    {
      entry: 'student-verification-status',
      actions: { ...replacement, id: 'current', changing: false, changed: true },
    },
  )
  await vi.waitFor(() => expect(button('Vérifier mes tarifs')).toBeDefined())
  expect(wrapper.text()).toContain('Valide à partir du 1 décembre 2099')
  expect(wrapper.text()).toContain('Conservée')
  expect(wrapper.text()).toContain('Privée')
  expect(button('Renouveler mon justificatif')).toBeUndefined()
  expect(
    request.mock.calls.every(([, options]) => !options?.method || options.method === 'GET'),
  ).toBe(true)
})

it.each([
  ['GRACE_PERIOD', 'À renouveler avant le 30 septembre 2027'],
  ['EXPIRED', 'Expiré le 31 août 2027'],
] as const)(
  'shows %s consistently on the dashboard, certificate and studies',
  async (validityStatus, label) => {
    const { wrapper, router, button } = await openDashboard(
      [{ ...accepted, validFrom: '2020-09-01' }],
      { validityStatus, educations: [verified], actions: { ...verified, canRenew: true } },
    )
    await vi.waitFor(() =>
      expect(wrapper.get('[aria-label="Statut du justificatif"]').text()).toBe(label),
    )
    expect(wrapper.text()).not.toContain('Justificatif accepté')
    await router.push({ name: 'student-verification-status' })
    await vi.waitFor(() => expect(button('Renouveler mon justificatif')).toBeDefined())
    expect(wrapper.text()).toContain(label)
    expect(wrapper.text()).not.toContain('Justificatif accepté')
    await router.push({ name: 'student-edit-studies' })
    await vi.waitFor(() => expect(button('Changer de formation')).toBeDefined())
    expect(wrapper.text()).toContain(label)
    expect(wrapper.text()).not.toContain('Justificatif accepté')
  },
)

it.each(['PENDING', 'REJECTED'] as const)(
  'keeps a newer %s decision ahead of expired coverage',
  async (status) => {
    const { wrapper } = await openDashboard([documentFor(status), accepted], {
      validityStatus: 'EXPIRED',
    })
    const expected = status === 'PENDING' ? 'En cours de vérification' : 'Refusé'
    await vi.waitFor(() =>
      expect(wrapper.get('[aria-label="Statut du justificatif"]').text()).toBe(expected),
    )
  },
)

it('renews only the same course without an education change confirmation', async () => {
  const { wrapper, button, fillDeposit, prepare, submit } = await openDashboard([accepted], {
    entry: 'student-verification-status',
    actions: { ...verified, canRenew: true },
  })
  await vi.waitFor(() => expect(button('Renouveler mon justificatif')).toBeDefined())
  expect(wrapper.get('nav a').attributes('href')).toBe('/compte/tableau-de-bord')
  expect(prepare).not.toHaveBeenCalled()
  await button('Renouveler mon justificatif').trigger('click')
  await vi.waitFor(() => expect(prepare).toHaveBeenCalledExactlyOnceWith('POST', undefined))
  const file = await fillDeposit()
  expect(wrapper.find('nav.profile-navigation').exists()).toBe(false)
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() => expect(submit).toHaveBeenCalledExactlyOnceWith('POST', verified.id, file))
  expect(wrapper.text()).not.toContain('Avant l’envoi')
})

it('blocks an unchanged course before the document step', async () => {
  const { wrapper, button, prepare, submit } = await openDashboard([refused], {
    entry: 'student-change-education',
    actions: replacement,
    unchanged: true,
  })
  await vi.waitFor(() => expect(button('Continuer vers le justificatif')).toBeDefined())
  await wrapper.get('form').trigger('submit')
  await vi.waitFor(() =>
    expect(wrapper.text()).toContain('Choisissez une autre formation pour poursuivre.'),
  )
  expect(wrapper.findComponent(BaseUpload).exists()).toBe(false)
  expect(prepare).not.toHaveBeenCalled()
  expect(submit).not.toHaveBeenCalled()
})

it('redirects a bookmarked change form to the pending review without an editable step', async () => {
  const { router, wrapper, submit } = await openDashboard(
    [{ ...documentFor('PENDING'), educationId: replacement.id }],
    {
      entry: 'student-change-education',
      actions: { ...replacement, canChange: false },
    },
  )
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('student-verification-status'))
  await vi.waitFor(() => expect(wrapper.text()).toContain('Notre équipe vérifie votre dossier'))
  expect(wrapper.find('form').exists()).toBe(false)
  expect(submit).not.toHaveBeenCalled()
})
