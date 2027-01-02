import { RouterLinkStub, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import {
  loadStudentPublication,
  publishStudentProfile,
  unpublishStudentProfile,
} from '@/domains/profile/api/studentPublicationApi'
import StudentPublicationCard from '@/domains/profile/components/StudentPublicationCard.vue'
import { deferred } from '@/tests/deferred'
import { ApiError } from '@/shared/api/apiClient'
import BaseModal from '@/shared/components/BaseModal.vue'

vi.mock('@/domains/profile/api/studentPublicationApi', () => ({
  loadStudentPublication: vi.fn(),
  publishStudentProfile: vi.fn(),
  unpublishStudentProfile: vi.fn(),
}))

const publicationPreview = {
  firstName: 'Camille',
  lastNameInitial: 'L',
  city: 'Grenoble',
  travelRadiusKm: 10,
}

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.resetAllMocks()
})

async function mountCard(needsResume = false) {
  const wrapper = mount(StudentPublicationCard, {
    props: { needsResume },
    attachTo: document.body,
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
  await flushPromises()
  return wrapper
}

function button(wrapper: Awaited<ReturnType<typeof mountCard>>, label: string) {
  return wrapper.findAll('button').find((item) => item.text() === label)
}

it('offers to publish a complete draft and shows the server state afterwards', async () => {
  vi.mocked(loadStudentPublication)
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [], publicationPreview })
    .mockResolvedValueOnce({ status: 'VISIBLE', missing: [] })
  const wrapper = await mountCard()
  expect(wrapper.findAll('h2').map((title) => title.text())).toEqual(['Profil non publié'])
  expect(wrapper.text()).toContain('Profil non publié')
  expect(wrapper.text()).not.toContain('Ces informations seront publiques')
  expect(wrapper.text()).not.toContain('Camille L.')
  expect(wrapper.text()).not.toContain('Grenoble')
  expect(wrapper.text()).not.toContain('10 km')
  expect(publishStudentProfile).not.toHaveBeenCalled()

  await button(wrapper, 'Publier mon profil')!.trigger('click')
  await flushPromises()

  expect(publishStudentProfile).toHaveBeenCalledOnce()
  expect(publishStudentProfile).toHaveBeenCalledWith(expect.any(AbortSignal), publicationPreview)
  expect(wrapper.text()).not.toContain('Camille L.')
  expect(wrapper.text()).toContain('Profil en ligne')
  expect(button(wrapper, 'Retirer mon profil')).toBeDefined()
})

it('requires a new click on refreshed values after a conflict', async () => {
  const latest = { ...publicationPreview, city: 'Ajaccio', travelRadiusKm: 15 }
  vi.mocked(loadStudentPublication)
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [], publicationPreview })
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [], publicationPreview: latest })
    .mockResolvedValueOnce({ status: 'VISIBLE', missing: [] })
  vi.mocked(publishStudentProfile).mockRejectedValueOnce(
    new ApiError(409, 'Conflict', 'PUBLIC_IDENTITY_CHANGED'),
  )
  const wrapper = await mountCard()
  await button(wrapper, 'Publier mon profil')!.trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Vos informations ont changé. Vérifiez-les avant de publier.')
  expect(wrapper.text()).not.toContain('Grenoble')
  expect(wrapper.text()).not.toContain('Ajaccio')
  expect(wrapper.emitted('refreshDetails')).toHaveLength(1)
  const refresh = deferred<void>()
  await wrapper.setProps({ detailsUnavailable: true })
  const restored = refresh.promise.then(() => wrapper.setProps({ detailsUnavailable: false }))
  expect(button(wrapper, 'Publier mon profil')!.element.disabled).toBe(true)
  await button(wrapper, 'Publier mon profil')!.trigger('click')
  expect(publishStudentProfile).toHaveBeenCalledOnce()
  refresh.resolve()
  await restored
  expect(button(wrapper, 'Publier mon profil')!.element.disabled).toBe(false)
  expect(document.activeElement?.textContent).toContain('Vos informations ont changé.')
  expect(publishStudentProfile).toHaveBeenCalledOnce()
  await button(wrapper, 'Publier mon profil')!.trigger('click')
  await flushPromises()
  expect(publishStudentProfile).toHaveBeenLastCalledWith(expect.any(AbortSignal), latest)
})

it('never offers publication without a complete preview', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({ status: 'DRAFT', missing: [] })
  const wrapper = await mountCard()
  expect(button(wrapper, 'Publier mon profil')).toBeUndefined()
  expect(button(wrapper, 'Réessayer')).toBeDefined()
})

it('links an unrecognized city to the profile editor and counts it only once', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: ['citySelection'],
  })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('86 %')
  expect(wrapper.text()).toContain('Choisissez une ville dans la liste.')
  expect(wrapper.findAllComponents(RouterLinkStub).map((link) => link.props('to'))).toEqual(
    expect.arrayContaining([{ name: 'student-edit-identity' }, { name: 'student-resume' }]),
  )
  expect(button(wrapper, 'Publier mon profil')).toBeUndefined()
})

it('offers separate resume and summary links in the incomplete profile card', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: ['travelRadiusKm', 'verification', 'somethingNew'],
  })
  const wrapper = await mountCard()

  const cards = wrapper.findAll('.base-card')
  expect(cards[0]!.text()).toContain(
    'Terminez votre inscription pour pouvoir publier votre profil.',
  )
  expect(cards[0]!.find('a').exists()).toBe(false)
  const progress = cards[1]!
  expect(progress.text()).toContain('Profil à compléter')
  expect(progress.text()).toContain('Il vous reste quelques étapes pour compléter votre profil.')
  expect(progress.findAll('a').map((link) => link.text())).toEqual([
    'Reprendre votre inscription',
    'Voir le récapitulatif',
  ])
  expect(wrapper.findAllComponents(RouterLinkStub).map((link) => link.props('to'))).toEqual([
    { name: 'student-resume' },
    { name: 'student-summary' },
  ])
  expect(progress.find('a a, a button, button a').exists()).toBe(false)
  const [resume, summary] = progress.findAll('a')
  expect(resume!.classes()).toContain('bg-epolia-primary')
  expect(summary!.classes()).toContain('border-epolia-primary')
  expect(summary!.classes()).not.toContain('bg-epolia-primary')
  expect(progress.text()).not.toContain('Il manque encore')
  expect(progress.find('ul').exists()).toBe(false)
  expect(button(wrapper, 'Publier mon profil')).toBeUndefined()
})

it('explains a refusal from the API and reloads what is missing', async () => {
  vi.mocked(loadStudentPublication)
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [], publicationPreview })
    .mockResolvedValueOnce({ status: 'DRAFT', missing: ['verification'] })
  vi.mocked(publishStudentProfile).mockRejectedValue(
    new ApiError(409, 'Conflict', 'PROFILE_NOT_PUBLISHABLE'),
  )
  const wrapper = await mountCard()

  await button(wrapper, 'Publier mon profil')!.trigger('click')
  await flushPromises()

  expect(wrapper.text()).toContain('il manque des éléments')
  expect(wrapper.text()).toContain('une fois votre justificatif accepté')
  expect(wrapper.findAllComponents(RouterLinkStub)).toHaveLength(0)
})

it('asks for confirmation before withdrawing the profile', async () => {
  vi.mocked(loadStudentPublication)
    .mockResolvedValueOnce({ status: 'VISIBLE', missing: [] })
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [], publicationPreview })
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
  expect(wrapper.text()).toContain('Profil à compléter')
  expect(wrapper.find('.base-progress-bar').exists()).toBe(false)
  expect(wrapper.getComponent(RouterLinkStub).props('to')).toEqual({ name: 'student-resume' })
})

it('offers to retry when the state cannot be loaded', async () => {
  vi.mocked(loadStudentPublication)
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [], publicationPreview })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Impossible de charger l’état de votre profil')

  await button(wrapper, 'Réessayer')!.trigger('click')
  await flushPromises()
  expect(wrapper.text()).toContain('Profil non publié')
})

it('keeps progress without repeating the pending status or offering another registration', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: ['verification'],
  })
  const wrapper = await mountCard()
  await wrapper.setProps({ hideVerificationHint: true })
  expect(wrapper.text()).toContain('86 %')
  expect(wrapper.text()).not.toContain('une fois votre justificatif accepté')
  expect(wrapper.text()).not.toContain('Il manque encore')
  expect(wrapper.findComponent(RouterLinkStub).exists()).toBe(false)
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

it('shows how complete the profile is, out of the 7 requirements of the API', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: ['description'],
  })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Terminez votre inscription')
  expect(wrapper.text()).toContain('86 %')
  expect(wrapper.get('.base-progress-bar-fill').attributes('style')).toContain('inline-size: 86%')
})

it('counts the certificate in the completion without listing it', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: ['description', 'verification'],
  })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('71 %')
  expect(wrapper.findAll('li')).toHaveLength(0)
})

it('hides the completion once nothing is missing', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: [],
    publicationPreview,
  })
  const wrapper = await mountCard()
  expect(wrapper.text()).toContain('Votre profil est complet')
  expect(wrapper.text()).not.toContain('Profil complété')
})

it('keeps the withdraw confirmation busy until the new state is loaded', async () => {
  let finishReload: (value: {
    status: 'DRAFT'
    missing: string[]
    publicationPreview: typeof publicationPreview
  }) => void = () => {}
  vi.mocked(loadStudentPublication)
    .mockResolvedValueOnce({ status: 'VISIBLE', missing: [] })
    .mockReturnValueOnce(new Promise((resolve) => (finishReload = resolve)))
  const wrapper = await mountCard()

  await button(wrapper, 'Retirer mon profil')!.trigger('click')
  const confirm = () =>
    [...document.body.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === 'Retirer',
    )
  confirm()!.click()
  await flushPromises()
  confirm()?.click()

  expect(unpublishStudentProfile).toHaveBeenCalledOnce()
  finishReload({ status: 'DRAFT', missing: [], publicationPreview })
  await flushPromises()
  expect(wrapper.text()).toContain('Profil non publié')
})

it('keeps the status region on the page while the state reloads', async () => {
  vi.mocked(loadStudentPublication)
    .mockResolvedValueOnce({ status: 'DRAFT', missing: [], publicationPreview })
    .mockResolvedValueOnce({ status: 'VISIBLE', missing: [] })
  const wrapper = await mountCard()
  const region = wrapper.get('[role="status"]').element

  await button(wrapper, 'Publier mon profil')!.trigger('click')
  await flushPromises()

  expect(wrapper.get('[role="status"]').element).toBe(region)
  expect(region.textContent).toContain('Profil en ligne')
})

it('distinguishes a missing upload from a decision still pending or refused', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: ['verification'],
  })
  const wrapper = await mountCard(true)
  expect(wrapper.text()).toContain('Reprendre votre inscription')
  expect(wrapper.text()).toContain('Terminez votre inscription')
  await wrapper.setProps({ needsResume: false })
  expect(wrapper.text()).not.toContain('Terminez votre inscription')
  await flushPromises()
  expect(wrapper.text()).not.toContain('Reprendre votre inscription')
  expect(button(wrapper, 'Publier mon profil')).toBeUndefined()
})

it('offers resume when prices are incomplete even if publication has no gaps', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: [],
    publicationPreview,
  })
  const wrapper = await mountCard(true)
  expect(wrapper.text()).toContain('Reprendre votre inscription')
  expect(wrapper.text()).not.toContain('100 %')
  expect(wrapper.text()).not.toContain('Terminez votre inscription')
  expect(publishStudentProfile).not.toHaveBeenCalled()
})

it('shows completion only when the server reports missing requirements', async () => {
  vi.mocked(loadStudentPublication).mockResolvedValue({ status: 'DRAFT', missing: ['description'] })
  const incomplete = await mountCard(true)
  expect(incomplete.text()).toContain('Profil à compléter')
  expect(button(incomplete, 'Publier mon profil')).toBeUndefined()
  vi.mocked(loadStudentPublication).mockResolvedValue({
    status: 'DRAFT',
    missing: [],
    publicationPreview,
  })
  const complete = await mountCard()
  expect(complete.text()).not.toContain('Profil à compléter')
  expect(button(complete, 'Publier mon profil')).toBeDefined()
  expect(publishStudentProfile).not.toHaveBeenCalled()
})
