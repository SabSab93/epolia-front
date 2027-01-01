import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  loadStudentPresentation,
  saveStudentPresentation,
} from '@/domains/profile/api/studentPresentationApi'
import { ApiError } from '@/shared/api/apiClient'
import StudentIdentity from '@/domains/profile/views/StudentIdentity.vue'
import { loadProfileCity, saveProfileCity } from '@/domains/profile/api/profileCityApi'

vi.mock('@/domains/profile/api/profileCityApi', () => ({
  loadProfileCity: vi.fn(),
  saveProfileCity: vi.fn(),
}))

vi.mock('@/domains/profile/api/studentPresentationApi', () => ({
  loadStudentPresentation: vi.fn(),
  saveStudentPresentation: vi.fn(),
}))
enableAutoUnmount(afterEach)

const load = vi.mocked(loadStudentPresentation)
const save = vi.mocked(saveStudentPresentation)
const saved = { isDraft: true, description: 'Bonjour', travelRadiusKm: 10 }
const draft = { isDraft: true, description: null, travelRadiusKm: null }

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(loadProfileCity).mockResolvedValue('Grenoble (38)')
  load.mockResolvedValue(saved)
  save.mockImplementation(async (data) => data)
})
afterEach(() => vi.unstubAllGlobals())

async function mountStep() {
  const wrapper = mount(StudentIdentity)
  await flushPromises()
  return wrapper
}

it('requires selection before saving an old free-text city', async () => {
  load.mockResolvedValue({ ...saved, requiresCitySelection: true })
  vi.mocked(loadProfileCity).mockResolvedValue('ancienne saisie')
  const wrapper = await mountStep()
  expect(wrapper.emitted('restored')).toEqual([[false]])
  expect(wrapper.text()).toContain('Choisissez une ville dans la liste.')
  await wrapper.get('form').trigger('submit')
  expect(save).not.toHaveBeenCalled()
  expect(saveProfileCity).not.toHaveBeenCalled()
})

it('prefills the saved presentation with the Figma limit and advice', async () => {
  load.mockResolvedValue({ ...saved, description: 'Patiente et claire.' })
  const wrapper = await mountStep()

  expect(wrapper.get('textarea').element.value).toBe('Patiente et claire.')
  expect(wrapper.get('textarea').attributes('maxlength')).toBe('350')
  expect(wrapper.get('[data-testid="character-count"]').text()).toBe('19 / 350')
  expect(wrapper.text()).toContain('Citez votre formation et votre façon de travailler')
  expect(wrapper.emitted('restored')).toEqual([[true]])
  expect(wrapper.get<HTMLInputElement>('[role=combobox]').element.value).toBe('Grenoble (38)')
  expect(wrapper.get<HTMLInputElement>('input[value="10"]').element.checked).toBe(true)
})

it('saves the presentation and continues to the next step', async () => {
  load.mockResolvedValue(draft)
  vi.mocked(loadProfileCity).mockResolvedValue(null)
  const wrapper = await mountStep()
  expect(wrapper.emitted('restored')).toEqual([[false]])

  await wrapper.get('textarea').setValue('Bonjour')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  expect(save).toHaveBeenCalledWith(
    { description: 'Bonjour', travelRadiusKm: null },
    expect.any(AbortSignal),
    false,
  )
  expect(saveProfileCity).not.toHaveBeenCalled()
  expect(wrapper.emitted('saved')).toEqual([[undefined, false]])
})

const refused = 'Vos réponses restent à l’écran. Vérifiez votre saisie, puis réessayez.'
const uncertain = 'Enregistrement non confirmé. Vos réponses restent à l’écran.'

it.each([
  [new ApiError(400, 'internal', 'VALIDATION_ERROR', { message: 'do not display' }), refused],
  [new ApiError(500, 'internal', 'VALIDATION_ERROR'), uncertain],
  [new ApiError(400, 'VALIDATION_ERROR'), uncertain],
  [new TypeError('Failed to fetch'), uncertain],
] as const)('keeps the answers editable after a failed save (%s)', async (cause, message) => {
  save.mockRejectedValueOnce(cause)
  const wrapper = mount(StudentIdentity, { attachTo: document.body })
  await flushPromises()
  await wrapper.get('textarea').setValue('Texte à corriger')
  await wrapper.get('form').trigger('submit')
  await flushPromises()

  const alert = wrapper.get('[role=alert]')
  expect(alert.text()).toBe(message)
  expect(document.activeElement).toBe(alert.element)
  expect(wrapper.get('textarea').element.value).toBe('Texte à corriger')
  expect(wrapper.get<HTMLInputElement>('[role=combobox]').element.value).toBe('Grenoble (38)')
  expect(wrapper.get<HTMLInputElement>('input[value="10"]').element.checked).toBe(true)
  expect(wrapper.emitted('saved')).toBeUndefined()

  await wrapper.get('textarea').setValue('Texte corrigé')
  expect(alert.text()).toBe('')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(save).toHaveBeenLastCalledWith(
    { description: 'Texte corrigé', travelRadiusKm: 10 },
    expect.any(AbortSignal),
    false,
  )
  expect(wrapper.emitted('saved')).toEqual([[undefined, true]])
})

it('offers to retry when loading fails', async () => {
  load.mockRejectedValueOnce(new Error('network'))
  load.mockResolvedValueOnce(saved)
  const wrapper = await mountStep()

  expect(wrapper.text()).toContain('Impossible de charger votre présentation.')
  await wrapper.get('button').trigger('click')
  await flushPromises()

  expect(wrapper.get('textarea').element.value).toBe('Bonjour')
})

it('retains a custom distance and lets the student switch back to a preset', async () => {
  load.mockResolvedValue({ ...saved, travelRadiusKm: 8 })
  const wrapper = await mountStep()
  expect(wrapper.get<HTMLInputElement>('input[inputmode="numeric"]').element.value).toBe('8')
  await wrapper.get('input[value="5"]').setValue()
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(save).toHaveBeenCalledWith(
    { description: 'Bonjour', travelRadiusKm: 5 },
    expect.any(AbortSignal),
    false,
  )
})

it('blocks invalid custom distances and saves whole kilometres', async () => {
  const wrapper = await mountStep()
  await wrapper.get('input[value="other"]').setValue()
  const field = wrapper.get('input[inputmode="numeric"]')
  for (const value of ['', '0', '-1', '3.2', '2e3', '2147483648']) {
    await field.setValue(value)
    await wrapper.get('form').trigger('submit')
    expect(field.attributes('aria-invalid')).toBe('true')
    expect(save).not.toHaveBeenCalled()
  }
  await field.setValue('22')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(save).toHaveBeenCalledWith(
    { description: 'Bonjour', travelRadiusKm: 22 },
    expect.any(AbortSignal),
    false,
  )
})

it.each([
  [new ApiError(400, 'internal', 'VALIDATION_ERROR'), refused],
  [new Error('offline'), uncertain],
] as const)('retries the city after saving the presentation (%s)', async (cause, message) => {
  vi.mocked(saveProfileCity).mockRejectedValueOnce(cause)
  const wrapper = await mountStep()
  await wrapper.get('input[role="combobox"]').setValue('')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(saveProfileCity).toHaveBeenCalledWith(null, expect.any(AbortSignal), false)
  expect(wrapper.emitted('saved')).toBeUndefined()
  expect(wrapper.get('[role=alert]').text()).toBe(message)
  expect(wrapper.get('textarea').element.value).toBe('Bonjour')
  expect(wrapper.get<HTMLInputElement>('[role=combobox]').element.value).toBe('')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(saveProfileCity).toHaveBeenCalledTimes(2)
  expect(wrapper.emitted('saved')).toEqual([[undefined, false]])
})

it('searches locally, ignores accents and only saves a selected municipality', async () => {
  const fetchCities = vi.fn().mockResolvedValue(
    Response.json([
      { nom: 'Échirolles', codeDepartement: '38', codesPostaux: ['38130'] },
      { nom: 'Lyon', codeDepartement: '69', codesPostaux: ['69001'] },
    ]),
  )
  vi.stubGlobal('fetch', fetchCities)
  const wrapper = await mountStep()
  const field = wrapper.get('input[role="combobox"]')
  await field.setValue('12 rue fictive')
  await flushPromises()
  await wrapper.get('form').trigger('submit')
  expect(save).not.toHaveBeenCalled()
  expect(wrapper.text()).toContain('Choisissez une ville dans la liste.')
  await field.trigger('click')
  await field.setValue('echi')
  await flushPromises()
  expect(fetchCities).toHaveBeenCalledTimes(1)
  expect(fetchCities.mock.calls[0]![0]).toBe(
    'https://geo.api.gouv.fr/communes?fields=nom,codeDepartement,codesPostaux&format=json',
  )
  expect(wrapper.findAll('[role="option"]')).toHaveLength(1)
  await wrapper.get('[role="option"]').trigger('click')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(saveProfileCity).toHaveBeenCalledWith('Échirolles (38)', expect.any(AbortSignal), false)
})

it('matches the Figma postcode example without saving a district and retries after a lost response', async () => {
  vi.mocked(loadProfileCity).mockResolvedValue(null)
  vi.mocked(saveProfileCity).mockRejectedValueOnce(new Error('timeout'))
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        Response.json([
          { nom: 'Grenoble', codeDepartement: '38', codesPostaux: ['38000', '38100'] },
        ]),
      ),
  )
  const wrapper = await mountStep()
  const field = wrapper.get('input[role="combobox"]')
  await field.trigger('click')
  await field.setValue('38000 Grenoble')
  await flushPromises()
  expect(wrapper.get('[role="option"]').text()).toBe('Grenoble (38)')
  await wrapper.get('[role="option"]').trigger('click')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(saveProfileCity).toHaveBeenCalledWith('Grenoble (38)', expect.any(AbortSignal), false)
  expect(wrapper.emitted('saved')).toBeUndefined()
  await field.setValue('')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(saveProfileCity).toHaveBeenLastCalledWith(null, expect.any(AbortSignal), false)
  expect(wrapper.emitted('saved')).toEqual([[undefined, false]])
})

it('puts homonyms before partial matches, even beyond the first page', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      Response.json([
        ...Array.from({ length: 20 }, (_, i) => ({
          nom: 'Saint-Denis-' + i,
          codeDepartement: '01',
          codesPostaux: ['01000'],
        })),
        { nom: 'Saint-Denis', codeDepartement: '93', codesPostaux: ['93200'] },
        { nom: 'Saint-Denis', codeDepartement: '974', codesPostaux: ['97400'] },
      ]),
    ),
  )
  const wrapper = await mountStep()
  const field = wrapper.get('input[role="combobox"]')
  await field.trigger('click')
  await field.setValue('saint denis')
  await flushPromises()
  const options = wrapper.findAll('[role=option]')
  expect(options.slice(0, 2).map((option) => option.text())).toEqual([
    'Saint-Denis (93)',
    'Saint-Denis (974)',
  ])
  await options[0]!.trigger('click')
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(wrapper.emitted('saved')).toEqual([[undefined, true]])
})

it('can retry a failed lookup without losing the text or saving a free-form address', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(
        Response.json([{ nom: 'Grenoble', codeDepartement: '38', codesPostaux: ['38000'] }]),
      ),
  )
  const wrapper = await mountStep()
  const field = wrapper.get<HTMLInputElement>('input[role="combobox"]')
  await field.setValue('inconnue')
  await flushPromises()
  await wrapper.get('form').trigger('submit')
  expect(wrapper.text()).toContain('Liste indisponible')
  expect(field.attributes('aria-expanded')).toBe('false')
  await field.trigger('click')
  await flushPromises()
  expect(field.element.value).toBe('inconnue')
  expect(wrapper.text()).toContain('Aucune ville trouvée.')
  expect(saveProfileCity).not.toHaveBeenCalled()
})

it('matches a pasted Corsican department without changing its case in the label', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        Response.json([{ nom: 'Ajaccio', codeDepartement: '2A', codesPostaux: ['20000'] }]),
      ),
  )
  const wrapper = await mountStep()
  await wrapper.get('input[role="combobox"]').setValue('Ajaccio (2A)')
  await flushPromises()
  expect(wrapper.get('[role="option"]').text()).toBe('Ajaccio (2A)')
})
