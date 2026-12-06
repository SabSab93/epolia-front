import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import {
  loadStudentPublication,
  publishStudentProfile,
  unpublishStudentProfile,
} from '@/domains/profile/api/studentPublicationApi'
import StudentPublicationCard from '@/domains/profile/components/StudentPublicationCard.vue'
import { ApiError } from '@/shared/api/apiClient'
import BaseModal from '@/shared/components/BaseModal.vue'

vi.mock('@/domains/profile/api/studentPublicationApi', () => ({
  loadStudentPublication: vi.fn(),
  publishStudentProfile: vi.fn(),
  unpublishStudentProfile: vi.fn(),
}))

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.resetAllMocks()
})

async function mountCard() {
  const wrapper = mount(StudentPublicationCard, { attachTo: document.body })
  await flushPromises()
  return wrapper
}

function button(wrapper: Awaited<ReturnType<typeof mountCard>>, label: string) {
  return wrapper.findAll('button').find((item) => item.text() === label)
}

it('offers to publish a complete draft and shows the server state afterwards', async () => {
  vi.mocked(loadStudentPublication)
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [] })
    .mockResolvedValueOnce({ status: 'VISIBLE', missing: [] })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Profil non publié')

  await button(wrapper, 'Publier mon profil')!.trigger('click')
  await flushPromises()

  expect(publishStudentProfile).toHaveBeenCalledOnce()
  expect(wrapper.text()).toContain('Profil en ligne')
  expect(button(wrapper, 'Retirer mon profil')).toBeDefined()
})

it('lists what is missing in French and hides the publish button', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: ['travelRadiusKm', 'verification', 'somethingNew'],
  })
  const wrapper = await mountCard()

  expect(wrapper.text()).toContain('Votre rayon de déplacement')
  expect(wrapper.text()).toContain('Un autre élément de votre profil')
  expect(button(wrapper, 'Publier mon profil')).toBeUndefined()
})

it('explains a refusal from the API and reloads what is missing', async () => {
  vi.mocked(loadStudentPublication)
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [] })
    .mockResolvedValueOnce({ status: 'DRAFT', missing: ['verification'] })
  vi.mocked(publishStudentProfile).mockRejectedValue(
    new ApiError(409, 'Conflict', 'PROFILE_NOT_PUBLISHABLE'),
  )
  const wrapper = await mountCard()

  await button(wrapper, 'Publier mon profil')!.trigger('click')
  await flushPromises()

  expect(wrapper.text()).toContain('il manque des éléments')
  expect(wrapper.text()).toContain('une fois votre justificatif accepté')
})

it('asks for confirmation before withdrawing the profile', async () => {
  vi.mocked(loadStudentPublication)
    .mockResolvedValueOnce({ status: 'VISIBLE', missing: [] })
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [] })
  const wrapper = await mountCard()

  await button(wrapper, 'Retirer mon profil')!.trigger('click')
  expect(unpublishStudentProfile).not.toHaveBeenCalled()
  expect(wrapper.findComponent(BaseModal).props('title')).toBe('Retirer votre profil ?')

  const confirm = [...document.body.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === 'Retirer',
  )!
  confirm.click()
  await flushPromises()

  expect(unpublishStudentProfile).toHaveBeenCalledOnce()
  expect(wrapper.text()).toContain('Profil non publié')
})

it('shows a published profile hidden by a missing item', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'VISIBLE',
    missing: ['verification'],
  })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Profil publié mais masqué')
  expect(button(wrapper, 'Retirer mon profil')).toBeDefined()
})

it('offers no action on a suspended profile', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({ status: 'SUSPENDED', missing: [] })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Profil suspendu')
  expect(wrapper.findAll('button')).toHaveLength(0)
})

it('asks to finish the onboarding when the profile does not exist yet', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue(null)
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Terminez votre inscription')
})

it('offers to retry when the state cannot be loaded', async () => {
  vi.mocked(loadStudentPublication)
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [] })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Impossible de charger l’état de votre profil')

  await button(wrapper, 'Réessayer')!.trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Profil non publié')
})

it('points to the certificate card instead of listing the certificate again', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: ['verification'],
  })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('une fois votre justificatif accepté')
  expect(wrapper.text()).not.toContain('Il manque encore')
  expect(button(wrapper, 'Publier mon profil')).toBeUndefined()
})

it('does not mention the certificate on a suspended profile', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'SUSPENDED',
    missing: ['verification'],
  })
  const wrapper = await mountCard()
  expect(wrapper.text()).not.toContain('justificatif')
})

it('shows how complete the profile is, out of the 8 requirements of the API', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: ['description'],
  })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Complétez-le pour pouvoir le publier')
  expect(wrapper.text()).toContain('Profil complété à 88 %')
  expect(wrapper.text()).toContain('Votre présentation')
})

it('counts the certificate in the completion without listing it', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: ['description', 'verification'],
  })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Profil complété à 75 %')
  expect(wrapper.findAll('li')).toHaveLength(1)
})

it('hides the completion once nothing is missing', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({ status: 'DRAFT', missing: [] })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Votre profil est complet')
  expect(wrapper.text()).not.toContain('Profil complété')
})
