// Fixed zone so local times are the same on any machine.
process.env.TZ = 'Europe/Paris'

import { defineComponent } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as api from '@/domains/availability/api/studentAvailabilitiesApi'
import StudentAvailabilityCalendar from '@/domains/availability/components/StudentAvailabilityCalendar.vue'
import type { IStudentAvailabilityDto } from '@/domains/availability/models/dtos/studentAvailability.dto'
import { ApiError } from '@/shared/api/apiClient'

vi.mock('@/domains/availability/api/studentAvailabilitiesApi')

// Wednesday 2 December 2026, 10:00 in Paris.
const morning: IStudentAvailabilityDto = {
  id: 'morning',
  startsAt: '2026-12-02T13:00:00.000Z',
  endsAt: '2026-12-02T16:00:00.000Z',
}

let wrapper: VueWrapper
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T10:00:00'))
  vi.resetAllMocks()
  vi.mocked(api.loadAvailabilities).mockResolvedValue([morning])
})
afterEach(() => {
  wrapper?.unmount()
  vi.useRealTimers()
})

const otherPage = defineComponent({ template: '<p>Autre page</p>' })

async function open() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: otherPage },
      {
        path: '/onboarding',
        name: 'student-onboarding',
        component: otherPage,
      },
      { path: '/dispos', name: 'student-availabilities', component: StudentAvailabilityCalendar },
    ],
  })
  await router.push('/dispos')
  wrapper = mount(RouterView, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return router
}

function button(name: string) {
  const found = Array.from(document.body.querySelectorAll('button')).find(
    (element) =>
      element.getAttribute('aria-label') === name || element.textContent?.trim() === name,
  )
  expect(found, name).toBeDefined()
  return found!
}

function timeInputs() {
  return wrapper.findAll('input[type="time"]')
}

async function click(name: string) {
  button(name).click()
  await flushPromises()
}

it('loads the current week and shows the slots of today', async () => {
  await open()

  const [from, to] = vi.mocked(api.loadAvailabilities).mock.calls[0]!
  expect(from).toEqual(new Date('2026-11-30T00:00:00'))
  expect(to).toEqual(new Date('2026-12-07T00:00:00'))
  expect(wrapper.text()).toContain('mercredi 2 décembre')
  expect(button('mercredi 2 décembre, aujourd’hui, avec des créneaux')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(timeInputs().map((input) => (input.element as HTMLInputElement).value)).toEqual([
    '14:00',
    '17:00',
  ])
})

it('shows an empty day', async () => {
  await open()
  await click('jeudi 3 décembre')

  expect(wrapper.text()).toContain('Aucun créneau ce jour-là.')
  expect(timeInputs()).toHaveLength(0)
})

// Leaving a row (focus moves outside it) is what saves it.
async function leaveRow(index: number) {
  await wrapper.findAll('fieldset')[index]!.trigger('focusout', { relatedTarget: null })
  await flushPromises()
}

function rowStatus(index: number) {
  return wrapper.findAll('fieldset')[index]!.find('.slot-status [aria-label]')
}

it('saves a new slot once when the student leaves the row', async () => {
  vi.mocked(api.createAvailability).mockResolvedValue({
    id: 'evening',
    startsAt: '2026-12-03T17:00:00.000Z',
    endsAt: '2026-12-03T19:00:00.000Z',
  })
  await open()
  await click('jeudi 3 décembre')
  await click('Ajouter un créneau')
  await timeInputs()[0]!.setValue('18:00')
  await timeInputs()[1]!.setValue('20:00')

  const fieldset = wrapper.get('fieldset')
  await fieldset.trigger('focusout', { relatedTarget: null })
  await fieldset.trigger('focusout', { relatedTarget: null })
  await flushPromises()

  expect(api.createAvailability).toHaveBeenCalledTimes(1)
  expect(vi.mocked(api.createAvailability).mock.calls[0]![0]).toEqual({
    startsAt: new Date('2026-12-03T18:00:00'),
    endsAt: new Date('2026-12-03T20:00:00'),
  })
  expect(rowStatus(0).attributes('aria-label')).toBe('Enregistré')
  expect(wrapper.get('[role="status"]').text()).toBe('Créneau de 18:00 à 20:00 enregistré.')
  expect(button('jeudi 3 décembre, avec des créneaux')).toBeDefined()
  expect(wrapper.find('button[type="submit"]').exists()).toBe(false)

  await timeInputs()[1]!.setValue('21:00')
  expect(rowStatus(0).exists()).toBe(false)
})

it('does not save while moving from De to À or with one time missing', async () => {
  await open()
  await click('Ajouter un créneau')
  await timeInputs()[2]!.setValue('15:00')
  await wrapper
    .findAll('fieldset')[1]!
    .trigger('focusout', { relatedTarget: timeInputs()[3]!.element })
  await leaveRow(1)

  expect(api.createAvailability).not.toHaveBeenCalled()
  expect(wrapper.findAll('fieldset')[1]!.text()).not.toContain('Pas enregistré')
})

it('saves a slot that ends at midnight', async () => {
  vi.mocked(api.createAvailability).mockResolvedValue({
    id: 'evening',
    startsAt: '2026-12-03T19:00:00.000Z',
    endsAt: '2026-12-03T23:00:00.000Z',
  })
  await open()
  await click('jeudi 3 décembre')
  await click('Ajouter un créneau')
  await timeInputs()[0]!.setValue('20:00')
  await timeInputs()[1]!.setValue('00:00')
  await leaveRow(0)

  expect(vi.mocked(api.createAvailability).mock.calls[0]![0]).toEqual({
    startsAt: new Date('2026-12-03T20:00:00'),
    endsAt: new Date('2026-12-04T00:00:00'),
  })
})

it('refuses an end before the start', async () => {
  await open()
  await click('jeudi 3 décembre')
  await click('Ajouter un créneau')
  await timeInputs()[0]!.setValue('16:00')
  await timeInputs()[1]!.setValue('14:00')
  await leaveRow(0)

  expect(api.createAvailability).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain(
    'Pas enregistré : l’heure de fin doit être après l’heure de début.',
  )
})

it('keeps the times and names the slot it overlaps', async () => {
  vi.mocked(api.createAvailability).mockRejectedValue(
    new ApiError(409, 'Conflict', 'AVAILABILITY_OVERLAP'),
  )
  await open()
  await click('Ajouter un créneau')
  await timeInputs()[2]!.setValue('15:00')
  await timeInputs()[3]!.setValue('18:00')
  await leaveRow(1)

  expect(wrapper.text()).toContain('Pas enregistré : ce créneau chevauche celui de 14:00 à 17:00.')
  expect(rowStatus(1).attributes('aria-label')).toBe('Pas enregistré')
  expect((timeInputs()[2]!.element as HTMLInputElement).value).toBe('15:00')
})

it('refuses a slot that is already over without calling the API', async () => {
  await open()
  await click('Ajouter un créneau')
  await timeInputs()[2]!.setValue('07:00')
  await timeInputs()[3]!.setValue('08:00')
  await leaveRow(1)

  expect(api.createAvailability).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('Pas enregistré : ce créneau est déjà passé.')
})

it('offers to retry after a network error', async () => {
  vi.mocked(api.updateAvailability)
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce({ ...morning, endsAt: '2026-12-02T17:00:00.000Z' })
  await open()
  await timeInputs()[1]!.setValue('18:00')
  await leaveRow(0)

  expect(wrapper.text()).toContain('Pas enregistré : vérifiez votre connexion.')
  await click('Réessayer')
  expect(api.updateAvailability).toHaveBeenCalledTimes(2)
  expect(rowStatus(0).attributes('aria-label')).toBe('Enregistré')
})

it('updates only the changed slot', async () => {
  vi.mocked(api.updateAvailability).mockResolvedValue({
    ...morning,
    endsAt: '2026-12-02T17:00:00.000Z',
  })
  await open()
  await timeInputs()[1]!.setValue('18:00')
  await leaveRow(0)

  expect(api.updateAvailability).toHaveBeenCalledWith('morning', {
    startsAt: new Date('2026-12-02T14:00:00'),
    endsAt: new Date('2026-12-02T18:00:00'),
  })
  expect(api.createAvailability).not.toHaveBeenCalled()
})

it('saves again the times changed during a save, without a duplicate', async () => {
  let finish!: (slot: IStudentAvailabilityDto) => void
  vi.mocked(api.createAvailability).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  vi.mocked(api.updateAvailability).mockResolvedValue({
    id: 'evening',
    startsAt: '2026-12-03T17:00:00.000Z',
    endsAt: '2026-12-03T20:00:00.000Z',
  })
  await open()
  await click('jeudi 3 décembre')
  await click('Ajouter un créneau')
  await timeInputs()[0]!.setValue('18:00')
  await timeInputs()[1]!.setValue('20:00')
  await leaveRow(0)
  await timeInputs()[1]!.setValue('21:00')
  await leaveRow(0)

  finish({
    id: 'evening',
    startsAt: '2026-12-03T17:00:00.000Z',
    endsAt: '2026-12-03T19:00:00.000Z',
  })
  await flushPromises()

  expect(api.createAvailability).toHaveBeenCalledTimes(1)
  expect(api.updateAvailability).toHaveBeenCalledWith('evening', {
    startsAt: new Date('2026-12-03T18:00:00'),
    endsAt: new Date('2026-12-03T21:00:00'),
  })
})

it('deletes a saved slot only after confirmation', async () => {
  vi.mocked(api.deleteAvailability).mockResolvedValue()
  await open()

  await click('Supprimer le créneau 1')
  expect(document.body.textContent).toContain('mercredi 2 décembre, de 14:00 à 17:00.')
  await click('Annuler')
  expect(api.deleteAvailability).not.toHaveBeenCalled()

  await click('Supprimer le créneau 1')
  await click('Supprimer')
  expect(api.deleteAvailability).toHaveBeenCalledWith('morning', expect.any(AbortSignal))
  expect(timeInputs()).toHaveLength(0)
  expect(button('mercredi 2 décembre, aujourd’hui')).toBeDefined()
})

it('keeps the slot when deleting fails', async () => {
  vi.mocked(api.deleteAvailability).mockRejectedValue(new Error('network'))
  await open()
  await click('Supprimer le créneau 1')
  await click('Supprimer')

  expect(document.body.textContent).toContain('Le créneau n’a pas pu être supprimé.')
  expect(timeInputs()).toHaveLength(2)
})

it('copies a slot to another day as a new slot', async () => {
  vi.mocked(api.createAvailability).mockResolvedValue({
    id: 'copy',
    startsAt: '2026-12-05T13:00:00.000Z',
    endsAt: '2026-12-05T16:00:00.000Z',
  })
  await open()
  await click('Copier le créneau 1 vers un autre jour')
  const date = document.body.querySelector<HTMLInputElement>('input[type="date"]')!
  date.value = '2026-12-05'
  date.dispatchEvent(new Event('input'))
  await click('Copier')

  expect(vi.mocked(api.createAvailability).mock.calls[0]![0]).toEqual({
    startsAt: new Date('2026-12-05T14:00:00'),
    endsAt: new Date('2026-12-05T17:00:00'),
  })
  expect(api.updateAvailability).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('Créneau copié le samedi 5 décembre.')
  expect(button('samedi 5 décembre, avec des créneaux')).toBeDefined()
})

it('loads the next week and comes back to today', async () => {
  await open()
  await click('Semaine suivante')

  expect(vi.mocked(api.loadAvailabilities).mock.calls[1]![0]).toEqual(
    new Date('2026-12-07T00:00:00'),
  )
  await click('Aujourd’hui')
  expect(vi.mocked(api.loadAvailabilities)).toHaveBeenCalledTimes(3)
  expect(wrapper.text()).toContain('mercredi 2 décembre')
})

it('shows a past day without editing it', async () => {
  await open()
  await click('lundi 30 novembre')

  expect(wrapper.find('form').exists()).toBe(false)
})

it('sends a student without a profile to the profile steps', async () => {
  vi.mocked(api.loadAvailabilities).mockRejectedValue(
    new ApiError(404, 'Not Found', 'STUDENT_PROFILE_NOT_FOUND'),
  )
  await open()

  expect(wrapper.text()).toContain('Commencez votre profil étudiant')
  expect(wrapper.get('a').attributes('href')).toBe('/onboarding')
})

it('offers to retry when loading fails', async () => {
  vi.mocked(api.loadAvailabilities).mockRejectedValueOnce(new Error('network'))
  await open()

  expect(wrapper.text()).toContain('Impossible de charger vos disponibilités.')
  await click('Réessayer')
  expect(timeInputs()).toHaveLength(2)
})

it('creates again a slot deleted on another device', async () => {
  vi.mocked(api.updateAvailability).mockRejectedValue(
    new ApiError(404, 'Not Found', 'AVAILABILITY_NOT_FOUND'),
  )
  vi.mocked(api.createAvailability).mockResolvedValue({
    id: 'again',
    startsAt: '2026-12-02T13:00:00.000Z',
    endsAt: '2026-12-02T17:00:00.000Z',
  })
  await open()
  await timeInputs()[1]!.setValue('18:00')
  await leaveRow(0)

  expect(api.createAvailability).toHaveBeenCalledTimes(1)
  expect(rowStatus(0).attributes('aria-label')).toBe('Enregistré')
})

it('keeps a slot saved while the student already opened another day', async () => {
  let finish!: (slot: IStudentAvailabilityDto) => void
  vi.mocked(api.createAvailability).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  await open()
  await click('jeudi 3 décembre')
  await click('Ajouter un créneau')
  await timeInputs()[0]!.setValue('18:00')
  await timeInputs()[1]!.setValue('20:00')
  await leaveRow(0)
  await click('vendredi 4 décembre')

  finish({
    id: 'evening',
    startsAt: '2026-12-03T17:00:00.000Z',
    endsAt: '2026-12-03T19:00:00.000Z',
  })
  await flushPromises()
  expect(button('jeudi 3 décembre, avec des créneaux')).toBeDefined()
  await click('jeudi 3 décembre, avec des créneaux')
  expect(timeInputs().map((input) => (input.element as HTMLInputElement).value)).toEqual([
    '18:00',
    '20:00',
  ])
})

it('keeps a rejected slot on its own day, then saves the correction once', async () => {
  let reject!: (error: Error) => void
  vi.mocked(api.createAvailability)
    .mockReturnValueOnce(new Promise((_, fail) => (reject = fail)))
    .mockResolvedValueOnce({
      id: 'later',
      startsAt: '2026-12-02T16:00:00.000Z',
      endsAt: '2026-12-02T17:00:00.000Z',
    })
  await open()
  await click('Ajouter un créneau')
  await timeInputs()[2]!.setValue('15:00')
  await timeInputs()[3]!.setValue('18:00')
  await leaveRow(1)
  await click('jeudi 3 décembre')
  expect(timeInputs()).toHaveLength(0)
  reject(new ApiError(409, 'Conflict', 'AVAILABILITY_OVERLAP'))
  await flushPromises()

  const alert = wrapper.get('[role="alert"]')
  expect(alert.text()).toContain('mercredi 2 décembre')
  expect(alert.text()).toContain('Pas enregistré')
  expect(timeInputs()).toHaveLength(0)
  const today = 'mercredi 2 décembre, aujourd’hui, avec des créneaux'
  await click(today)
  const values = () => timeInputs().map((input) => (input.element as HTMLInputElement).value)
  expect(values()).toEqual(['14:00', '17:00', '15:00', '18:00'])
  expect(rowStatus(1).attributes('aria-label')).toBe('Pas enregistré')
  expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
  await timeInputs()[2]!.setValue('17:00')
  await leaveRow(1)
  await click('jeudi 3 décembre')
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  await click(today)
  expect(values()).toEqual(['14:00', '17:00', '17:00', '18:00'])
  expect(api.createAvailability).toHaveBeenCalledTimes(2)
})

it('keeps an edited slot once when returning before the update fails', async () => {
  let reject!: (error: Error) => void
  vi.mocked(api.updateAvailability).mockReturnValueOnce(new Promise((_, fail) => (reject = fail)))
  await open()
  await timeInputs()[1]!.setValue('18:00')
  await leaveRow(0)
  await click('jeudi 3 décembre')
  await click('mercredi 2 décembre, aujourd’hui, avec des créneaux')
  reject(new Error('offline'))
  await flushPromises()

  expect(timeInputs()).toHaveLength(2)
  expect((timeInputs()[1]!.element as HTMLInputElement).value).toBe('18:00')
  expect(rowStatus(0).attributes('aria-label')).toBe('Pas enregistré')
  await timeInputs()[1]!.setValue('17:00')
  await leaveRow(0)
  await click('jeudi 3 décembre')
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  expect(api.updateAvailability).toHaveBeenCalledTimes(1)
})

it('blocks confirmation while a rejected day is being reloaded or cannot be opened', async () => {
  vi.mocked(api.createAvailability).mockRejectedValueOnce(new Error('offline'))
  await open()
  await click('Ajouter un créneau')
  await timeInputs()[2]!.setValue('18:00')
  await timeInputs()[3]!.setValue('19:00')
  await leaveRow(1)
  await click('Semaine suivante')
  let reject!: (error: Error) => void
  vi.mocked(api.loadAvailabilities).mockReturnValueOnce(new Promise((_, fail) => (reject = fail)))
  await click('Semaine précédente')

  const calendar = wrapper.getComponent(StudentAvailabilityCalendar)
  expect(await calendar.vm.confirmSaves()).toBe(false)
  expect(document.activeElement?.textContent).toContain('Pas enregistré')
  reject(new Error('offline'))
  await flushPromises()
  expect(await calendar.vm.confirmSaves()).toBe(false)
  await click('Réessayer')
  expect(rowStatus(1).attributes('aria-label')).toBe('Pas enregistré')
  await click('Supprimer le créneau 2')
  expect(await calendar.vm.confirmSaves()).toBe(true)
  expect(api.deleteAvailability).not.toHaveBeenCalled()
})

it('waits for a save in progress before loading another week', async () => {
  let finish!: (slot: IStudentAvailabilityDto) => void
  vi.mocked(api.updateAvailability).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  await open()
  await timeInputs()[1]!.setValue('18:00')
  await leaveRow(0)
  await click('Semaine suivante')
  expect(api.loadAvailabilities).toHaveBeenCalledTimes(1)

  finish({ ...morning, endsAt: '2026-12-02T17:00:00.000Z' })
  await flushPromises()
  expect(api.loadAvailabilities).toHaveBeenCalledTimes(2)
})

it('shows a slot copied to the day already open', async () => {
  vi.mocked(api.createAvailability).mockResolvedValue({
    id: 'copy',
    startsAt: '2026-12-02T18:00:00.000Z',
    endsAt: '2026-12-02T21:00:00.000Z',
  })
  await open()
  await click('Copier le créneau 1 vers un autre jour')
  const date = document.body.querySelector<HTMLInputElement>('input[type="date"]')!
  date.value = '2026-12-02'
  date.dispatchEvent(new Event('input'))
  await click('Copier')

  expect(timeInputs()).toHaveLength(4)
})
