import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { computed, ref } from 'vue'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import StudentDashboard from '@/domains/profile/views/StudentDashboard.vue'
import { useStudentVerificationHistory } from '@/domains/verification/composables/useStudentVerificationHistory'
import type { IStudentVerificationDto } from '@/domains/verification/models/dtos/studentVerification.dto'

vi.mock('@/domains/verification/composables/useStudentVerificationHistory', () => ({
  useStudentVerificationHistory: vi.fn(),
}))
enableAutoUnmount(afterEach)

function mountDashboard(verification: Partial<IStudentVerificationDto> | null) {
  vi.mocked(useStudentVerificationHistory).mockReturnValue({
    validUntil: ref('31 août 2027'),
    allowsPublicProfile: ref(true),
    verification: computed(() => verification),
    loading: ref(false),
    error: ref(''),
    reload: vi.fn(),
  } as unknown as ReturnType<typeof useStudentVerificationHistory>)
  const pinia = createPinia()
  if (verification?.educationId) {
    const auth = useAuthStore(pinia)
    auth.user = {
      id: 'student',
      roles: [AccountRoleEnum.Student],
      email: null,
      emailVerified: true,
    }
    vi.spyOn(auth, 'authenticatedFetch').mockImplementation(async (path) => {
      if (path === '/api/user-profiles/me')
        return Response.json({ userId: 'student', firstName: 'Camille', lastName: 'Laurent' })
      if (path === '/api/student-service-prices/me') return Response.json([])
      if (path === '/api/student-service-selection/me')
        return Response.json({
          revision: '0',
          domainId: null,
          domains: [],
          eligible: [],
          selected: [],
        })
      return Response.json([
        {
          id: 'current',
          title: 'Design',
          school: 'École',
          source: 'MANUAL',
          startDate: '2020-09-01',
          level: null,
          endDate: null,
          catalogCampusId: null,
          catalogOfferId: null,
          studyFieldId: null,
        },
      ])
    })
  }
  const push = vi.fn()
  const wrapper = mount(StudentDashboard, {
    global: {
      mocks: { $router: { push } },
      plugins: [pinia],
      stubs: {
        RouterLink: RouterLinkStub,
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
  expect(wrapper.get('.dashboard-header').text()).toContain('epolia.')
  expect(wrapper.get('h1.base-title').text()).toBe('Tableau de bord')
  expect(wrapper.get('section h2.base-title').text()).toBe('Gestion du profil')
  expect(wrapper.text()).not.toContain('Justificatif étudiant')
  expect(wrapper.text()).toContain('Études et justificatif')
  expect(wrapper.find('.dashboard-header img').exists()).toBe(false)
  expect(button(wrapper, 'Voir le détail')).toBeUndefined()

  await button(wrapper, 'Déposer mon justificatif')!.trigger('click')
  expect(push).toHaveBeenCalledWith({ name: 'student-verification' })
})

it('opens the certificate follow-up once one was sent', async () => {
  const { wrapper, push } = mountDashboard({ status: 'PENDING' })
  expect(wrapper.text()).toContain('En cours de vérification')
  expect(wrapper.find('[role="radiogroup"]').exists()).toBe(false)
  expect(button(wrapper, 'Déposer mon justificatif')).toBeUndefined()

  await button(wrapper, 'Voir le détail')!.trigger('click')
  expect(push).toHaveBeenCalledWith({ name: 'student-verification-status' })
})

it('shows a rejection beside the studies link without adding a separate row', async () => {
  const { wrapper } = mountDashboard({ status: 'REJECTED' })
  const status = wrapper.get('[aria-label="Statut du justificatif"]')
  expect(status.text()).toBe('Refusé')
  expect(status.element.parentElement?.previousElementSibling?.textContent).toContain(
    'Études et justificatif',
  )
  expect(wrapper.text()).not.toContain('Valide jusqu’au')
  expect(button(wrapper, 'Voir le détail')).toBeDefined()
})

it.each(['current', 'removed'])(
  'only marks the education covered by the approved certificate (%s)',
  async (educationId) => {
    const { wrapper } = mountDashboard({ status: 'APPROVED', educationId })
    await wrapper.setProps({ summary: true })
    await flushPromises()
    expect(wrapper.text()).toContain('Design')
    expect(wrapper.text().includes('Valide jusqu’au')).toBe(educationId === 'current')
    expect(wrapper.text().includes('Justificatif accepté')).toBe(educationId === 'current')
  },
)

it('puts profile actions before unavailable services and keeps them out of the private summary', async () => {
  const { wrapper } = mountDashboard(null)
  const dashboard = wrapper.text()
  expect(dashboard.indexOf('Gestion du profil')).toBeLessThan(dashboard.indexOf('Avis certifiés'))
  expect(dashboard).toContain('Ajouter une réalisation à mon portfolio')
  expect(dashboard).toContain('Portefeuille Mangopay')
  expect(dashboard).toContain('Missions en cours')
  expect(dashboard).toContain('Indisponible')
  expect(dashboard).not.toContain('€')
  for (const label of [
    'Voir mon portefeuille',
    'À valider',
    'En attente',
    'Historique',
    'Donner mon avis',
  ]) {
    expect(button(wrapper, label)?.element.disabled).toBe(true)
  }
  await wrapper.setProps({ summary: true })
  expect(wrapper.text()).not.toContain('Portefeuille Mangopay')
  for (const label of [
    'Informations personnelles',
    'Études et justificatif',
    'Compétences et services',
    'Tarif et disponibilités',
    'Portfolio',
    'Avis reçus',
    'Paramètres du compte',
    'Aide et contact',
    'Se déconnecter',
  ])
    expect(wrapper.text()).toContain(label)
  expect(button(wrapper, 'Voir mon profil comme un client')?.element.disabled).toBe(true)
})
