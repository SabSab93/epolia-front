import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { computed, ref } from 'vue'
import StudentDashboard from '@/domains/profile/views/StudentDashboard.vue'
import { useStudentVerificationHistory } from '@/domains/verification/composables/useStudentVerificationHistory'
import type { IStudentVerificationDto } from '@/domains/verification/models/dtos/studentVerification.dto'

vi.mock('@/domains/verification/composables/useStudentVerificationHistory', () => ({
  useStudentVerificationHistory: vi.fn(),
}))
enableAutoUnmount(afterEach)

function mountDashboard(verification: Partial<IStudentVerificationDto> | null) {
  vi.mocked(useStudentVerificationHistory).mockReturnValue({
    verification: computed(() => verification),
    loading: ref(false),
    error: ref(''),
    reload: vi.fn(),
  } as unknown as ReturnType<typeof useStudentVerificationHistory>)
  const push = vi.fn()
  const wrapper = mount(StudentDashboard, {
    global: {
      mocks: { $router: { push } },
      plugins: [createPinia()],
      stubs: {
        RouterLink: true,
        AppHeader: true,
        StudentNavigation: true,
        StudentPublicationCard: true,
      },
    },
  })
  return { wrapper, push }
}

const button = (wrapper: ReturnType<typeof mount>, label: string) =>
  wrapper.findAll('button').find((item) => item.text() === label)

it('offers to upload a certificate when none was sent yet', async () => {
  const { wrapper, push } = mountDashboard(null)
  expect(button(wrapper, 'Voir le statut')).toBeUndefined()

  await button(wrapper, 'Déposer mon justificatif')!.trigger('click')
  expect(push).toHaveBeenCalledWith({ name: 'student-verification' })
})

it('opens the certificate follow-up once one was sent', async () => {
  const { wrapper, push } = mountDashboard({ status: 'PENDING' })
  expect(wrapper.text()).toContain('En cours de vérification')
  expect(button(wrapper, 'Déposer mon justificatif')).toBeUndefined()

  await button(wrapper, 'Voir le statut')!.trigger('click')
  expect(push).toHaveBeenCalledWith({ name: 'student-verification-status' })
})
