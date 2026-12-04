import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import App from '@/App.vue'
import { readAccessToken } from '@/domains/auth/stores/sessionStorage'
import type {
  IStudentVerificationDto,
  StudentVerificationStatusTypes,
} from '@/domains/verification/models/dtos/studentVerification.dto'
import { createAppRouter } from '@/router'
import BaseUpload from '@/shared/components/BaseUpload.vue'

vi.mock('@/domains/auth/stores/sessionStorage', () => ({
  readAccessToken: vi.fn(),
  writeAccessToken: vi.fn(),
}))

enableAutoUnmount(afterEach)
afterEach(() => {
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

async function openDashboard(history: IStudentVerificationDto[], role = 'STUDENT') {
  vi.mocked(readAccessToken).mockResolvedValue('session-fictive')
  const submit = vi.fn()
  const request = vi.fn<typeof fetch>(async (input, options) => {
    const url = new URL(String(input))
    switch (url.pathname) {
      case '/api/auth/me':
        return Response.json({
          id: 'test',
          email: 'test@example.test',
          emailVerified: true,
          roles: [role],
        })
      case '/api/student-verifications/me':
        return Response.json({
          currentStatus: history[0]?.status ?? null,
          history,
          coverage: { ...dates, allowsPublicProfile: false, validityStatus: 'VALID' },
        })
      case '/api/student-verifications': {
        submit(options?.method, url.searchParams.get('educationId'), options?.body)
        const document = documentFor('PENDING')
        history.unshift(document)
        return Response.json(document, { status: 201 })
      }
      default:
        throw new Error('URL inattendue : ' + url.pathname)
    }
  })
  vi.stubGlobal('fetch', request)

  const pinia = createPinia()
  const router = createAppRouter(createMemoryHistory(), pinia)
  await router.push({ name: 'student-dashboard' })
  const wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  async function openStatus() {
    await vi.waitFor(() => expect(wrapper.text()).toContain('Voir le statut'))
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'Voir le statut')!
      .trigger('click')
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe('student-verification-status'),
    )
  }
  return { wrapper, router, submit, request, openStatus }
}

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
  const { wrapper, router, submit, openStatus } = await openDashboard(history)
  await openStatus()
  await vi.waitFor(() => expect(wrapper.text()).toContain(rejectionReason))
  await wrapper.get('button').trigger('click')
  const file = new File(['%PDF'], 'certificat-fictif.pdf', { type: 'application/pdf' })
  wrapper.getComponent(BaseUpload).vm.$emit('select', file)
  await wrapper.get<HTMLInputElement>('input[name="validFrom"]').setValue('2099-09-01')
  expect(wrapper.get<HTMLButtonElement>('button[type="submit"]').element.disabled).toBe(true)
  await wrapper.get<HTMLInputElement>('input[name="validUntil"]').setValue('2099-09-30')
  await wrapper.get('form').trigger('submit')

  await vi.waitFor(() => {
    expect(router.currentRoute.value.name).toBe('student-dashboard')
    expect(wrapper.get('h1').text()).toBe('Tableau de bord')
    expect(wrapper.text()).toContain('En cours de vérification')
  })
  expect(wrapper.text()).not.toContain('Refusé')
  expect(submit).toHaveBeenCalledExactlyOnceWith('POST', previous.educationId, file)
  expect(history[1]).toBe(previous)

  await openStatus()
  await vi.waitFor(() => expect(wrapper.get('h1').text()).toBe('Justificatif envoyé !'))
  expect(wrapper.text()).not.toContain(rejectionReason)
  expect(wrapper.text()).toContain('Vous pourrez choisir de publier votre profil après validation.')
  expect(wrapper.text()).not.toContain('En attendant')
})

it('renvoie le particulier à l’accueil sans demander d’historique', async () => {
  const { router, request, wrapper } = await openDashboard([], 'CUSTOMER')
  expect(router.currentRoute.value.name).toBe('home')
  await router.push({ name: 'student-verification-status' })
  expect(router.currentRoute.value.name).toBe('home')
  expect(wrapper.text()).not.toContain('Voir le statut')
  expect(
    request.mock.calls.every(([url]) => new URL(String(url)).pathname === '/api/auth/me'),
  ).toBe(true)
})
