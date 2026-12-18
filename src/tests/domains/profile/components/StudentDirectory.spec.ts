import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import StudentDirectory from '@/domains/profile/components/StudentDirectory.vue'
import { useAuthStore } from '@/domains/auth/stores/authStore'

const read = vi.fn<typeof fetch>()
function student(index: number) {
  return {
    userId: 'ade1710b-9fec-42c6-961c-be8bb1f6b25' + index,
    publicIdentity: {
      firstName: index ? 'Léa' : 'Noé',
      lastNameInitial: 'D',
      city: 'Grenoble',
      travelRadiusKm: 10,
    },
    services: [
      {
        id: 'hors-cesu-192',
        label: index ? 'Dépannage' : 'Installation',
        pricingType: 'HOURLY',
        priceCents: 1850,
      },
    ],
  }
}
function page(items = [student(0), student(1)], nextCursor: string | null = null) {
  return Response.json({ items, nextCursor })
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('fetch', read.mockReset())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

it.each([true, false])(
  'lists the right services with or without a signed-in student (%s)',
  async (member) => {
    if (member)
      useAuthStore().user = {
        id: 'student',
        roles: [AccountRoleEnum.Student],
        email: null,
        emailVerified: true,
      }
    read.mockResolvedValueOnce(page())
    const view = mount(StudentDirectory)
    expect(view.get('[role="status"]').text()).toContain('Chargement…')
    await flushPromises()
    expect(view.get('h1').text()).toBe('Liste des étudiants')
    const rows = view.findAll('section > ul > li')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('Noé D.')
    expect(rows[0]!.text()).toContain('Installation')
    expect(rows[0]!.text()).not.toContain('Dépannage')
    expect(rows[1]!.text()).toContain('Dépannage')
    view.unmount()
  },
)

it('allows retry and only announces a final empty response', async () => {
  read.mockRejectedValueOnce(new Error()).mockResolvedValueOnce(page([]))
  const view = mount(StudentDirectory)
  await flushPromises()
  expect(view.get('[role="alert"]').text()).toContain('Impossible de charger la liste.')
  expect(view.get('button').text()).toBe('Réessayer')
  await view.get('button').trigger('click')
  await flushPromises()
  expect(view.get('[role="status"]').text()).toBe('Aucun étudiant pour le moment.')
  view.unmount()
})

it('does not announce an empty directory when more candidates remain', async () => {
  read.mockResolvedValueOnce(page([], '40'))
  const view = mount(StudentDirectory)
  await flushPromises()
  expect(view.text()).not.toContain('Aucun étudiant')
  view.unmount()
})
