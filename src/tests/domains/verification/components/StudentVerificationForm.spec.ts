import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import StudentVerificationForm from '@/domains/verification/components/StudentVerificationForm.vue'
import { submitStudentVerification } from '@/domains/verification/api/studentVerificationApi'
import { ApiError } from '@/shared/api/apiClient'

vi.mock('@/domains/verification/api/studentVerificationApi', () => ({
  submitStudentVerification: vi.fn(),
}))

enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-03T23:15:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

function renderForm() {
  const wrapper = mount(StudentVerificationForm, {
    attachTo: document.body,
    props: {
      steps: [{ id: 'verification', label: 'Justificatif' }],
      educationId: 'education-test',
    },
  })
  return {
    wrapper,
    submit: wrapper.get<HTMLButtonElement>('button[type="submit"]'),
    start: wrapper.get<HTMLInputElement>('input[name="validFrom"]'),
    end: wrapper.get<HTMLInputElement>('input[name="validUntil"]'),
  }
}

function pdf() {
  return new File(['%PDF'], 'certificat-fictif.pdf', { type: 'application/pdf' })
}

it('affiche le compteur compact du parcours étudiant', async () => {
  const { wrapper } = renderForm()
  await wrapper.setProps({
    steps: [
      { id: 'identity', label: 'Identité', completed: true },
      { id: 'studies', label: 'Études', completed: true },
      { id: 'verification', label: 'Justificatif' },
      { id: 'services', label: 'Services' },
      { id: 'pricing', label: 'Tarif et disponibilités' },
      { id: 'summary', label: 'Récapitulatif' },
    ],
  })

  expect(
    wrapper.get('[aria-label="Progression du parcours étudiant"] [aria-live="polite"]').text(),
  ).toBe('3/6')
  expect(wrapper.get('[aria-current="step"]').text()).toContain('Justificatif')
})

it('active Continuer seulement quand le document et les deux dates sont valides', async () => {
  const { wrapper, submit, start, end } = renderForm()

  expect(submit.element.disabled).toBe(true)
  await wrapper.setProps({ modelValue: pdf() })
  await start.setValue('2026-12-05')
  expect(submit.element.disabled).toBe(true)

  await end.setValue('2026-12-04')
  expect(submit.element.disabled).toBe(true)
  expect(wrapper.text()).toContain('La date de fin doit être égale ou postérieure')
  await wrapper.get('form').trigger('submit')
  expect(submitStudentVerification).not.toHaveBeenCalled()

  await end.setValue('2026-12-05')
  expect(submit.element.disabled).toBe(false)
  await wrapper.setProps({ modelValue: null })
  expect(submit.element.disabled).toBe(true)
})

it('bloque une date échue selon la date à Paris et une pièce de type incorrect', async () => {
  const { wrapper, submit, start, end } = renderForm()
  await wrapper.setProps({ modelValue: pdf() })
  await start.setValue('2026-12-01')
  await end.setValue('2026-12-03')
  expect(submit.element.disabled).toBe(true)
  expect(wrapper.text()).toContain('La date de fin de validité est passée.')

  await end.setValue('2026-12-04')
  expect(submit.element.disabled).toBe(false)
  await wrapper.setProps({
    modelValue: new File(['notes'], 'notes.txt', { type: 'text/plain' }),
  })
  expect(submit.element.disabled).toBe(true)
})

it('rend le focus à la date de fin après un refus du serveur pour une date échue', async () => {
  vi.mocked(submitStudentVerification).mockRejectedValueOnce(
    new ApiError(400, 'Bad Request', 'STUDENT_DOCUMENT_ALREADY_EXPIRED'),
  )
  const { wrapper, submit, start, end } = renderForm()
  await wrapper.setProps({ modelValue: pdf() })
  await start.setValue('2026-12-01')
  await end.setValue('2026-12-04')
  expect(submit.element.disabled).toBe(false)

  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(wrapper.text()).toContain('La date de fin de validité est passée.')
  expect(end.element.disabled).toBe(false)
  expect(document.activeElement).toBe(end.element)
  expect(submit.element.disabled).toBe(true)
})
