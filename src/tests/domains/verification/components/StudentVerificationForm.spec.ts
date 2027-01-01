import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import StudentVerificationForm from '@/domains/verification/components/StudentVerificationForm.vue'
import {
  prepareStudentVerification,
  submitStudentVerification,
} from '@/domains/verification/api/studentVerificationApi'
import { ApiError } from '@/shared/api/apiClient'

vi.mock('@/domains/verification/api/studentVerificationApi', () => ({
  submitStudentVerification: vi.fn(),
  prepareStudentVerification: vi.fn(),
}))

enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.mocked(prepareStudentVerification).mockReset().mockResolvedValue(true)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-03T23:15:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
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

function photo(type = 'image/jpeg', pixels = 3200) {
  const bytes = new Uint8Array(100)
  const view = new DataView(bytes.buffer)
  if (type === 'image/png') {
    view.setUint32(0, 0x89504e47)
    view.setUint32(4, 0x0d0a1a0a)
    view.setUint32(12, 0x49484452)
    view.setUint32(16, pixels)
    view.setUint32(20, pixels)
  } else {
    bytes.set([255, 216, 255, 192, 0, 11, 8])
    view.setUint16(7, pixels)
    view.setUint16(9, pixels)
  }
  const file = new File([bytes], 'school-document.jpg', { type })
  vi.spyOn(file, 'slice').mockReturnValue({ arrayBuffer: async () => bytes.buffer } as Blob)
  return file
}

function mockPhotoTools(size = 55) {
  const close = vi.fn()
  const drawImage = vi.fn()
  const decode = vi.fn().mockResolvedValue({ width: 3200, height: 2400, close })
  vi.stubGlobal('createImageBitmap', decode)
  const revoke = vi.fn()
  let urlIndex = 0
  vi.stubGlobal(
    'URL',
    Object.assign(class extends URL {}, {
      createObjectURL: vi.fn(() => 'blob:test-' + ++urlIndex),
      revokeObjectURL: revoke,
    }),
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D)
  const encode = vi
    .spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementation((callback, type) => {
      callback(new Blob([new Uint8Array(size)], { type }))
    })
  return { close, decode, drawImage, encode, revoke }
}

async function filledForm(file: File) {
  const form = renderForm()
  await form.wrapper.setProps({ modelValue: file })
  await form.start.setValue('2026-12-01')
  await form.end.setValue('2027-06-30')
  await flushPromises()
  return form
}

it('keeps PDF bytes unchanged and does not create an image preview', async () => {
  const { decode } = mockPhotoTools()
  const original = pdf()
  const { wrapper } = await filledForm(original)
  expect(decode).not.toHaveBeenCalled()
  expect(wrapper.find('[type=checkbox]').exists()).toBe(false)
  await wrapper.get('form').trigger('submit')
  expect(vi.mocked(submitStudentVerification).mock.calls[0][0]).toBe(original)
})

it('offers a local JPEG copy only after selection and sends just the chosen file', async () => {
  const { drawImage, encode, close, decode, revoke } = mockPhotoTools()
  const original = photo()
  const { wrapper } = await filledForm(original)
  expect(decode).toHaveBeenCalledWith(original, { imageOrientation: 'from-image' })
  expect(close).toHaveBeenCalledOnce()
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 2400, 1800)
  expect(encode).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.85)
  const option = wrapper.get<HTMLInputElement>('[type=checkbox]')
  expect(option.element.checked).toBe(false)
  expect(wrapper.text()).toContain('L’original est sélectionné')
  await option.setValue(true)
  expect(wrapper.text()).toContain('sans les données de localisation')
  expect(revoke).toHaveBeenCalledWith('blob:test-1')
  expect(submitStudentVerification).not.toHaveBeenCalled()
  await wrapper.get('form').trigger('submit')
  const submitted = vi.mocked(submitStudentVerification).mock.calls[0][0]
  expect(submitted).not.toBe(original)
  expect(submitted).toMatchObject({ name: 'document.jpg', type: 'image/jpeg', size: 55 })
  wrapper.unmount()
  expect(revoke).toHaveBeenCalledWith('blob:test-2')
})

it('preserves PNG dimensions and never offers a larger file', async () => {
  const { drawImage, encode } = mockPhotoTools(140)
  const original = photo('image/png')
  const { wrapper } = await filledForm(original)
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 3200, 2400)
  expect(encode).toHaveBeenCalledWith(expect.any(Function), 'image/png', 0.85)
  expect(wrapper.find('[type=checkbox]').exists()).toBe(false)
  await wrapper.get('form').trigger('submit')
  expect(vi.mocked(submitStudentVerification).mock.calls[0][0]).toBe(original)
})

it('keeps a preview and the privacy warning when encoding fails', async () => {
  const { encode } = mockPhotoTools()
  encode.mockImplementationOnce((callback) => callback(null))
  const { wrapper } = await filledForm(photo())
  expect(wrapper.text()).toContain('Réduction indisponible')
  expect(wrapper.text()).toContain('données de localisation')
  expect(wrapper.text()).toContain('Voir l’original')
  expect(wrapper.find('[type=checkbox]').exists()).toBe(false)
})

it('rejects excessive dimensions before decoding', async () => {
  const { decode } = mockPhotoTools()
  const { wrapper, submit } = await filledForm(photo('image/png', 9000))
  expect(decode).not.toHaveBeenCalled()
  expect(submit.element.disabled).toBe(true)
  expect(wrapper.text()).toContain('Image illisible ou trop grande')
})

it('releases an obsolete bitmap without replacing the next selection', async () => {
  const { decode, encode, close } = mockPhotoTools()
  let complete!: (image: Partial<ImageBitmap>) => void
  decode.mockReturnValueOnce(
    new Promise((resolve) => {
      complete = resolve
    }),
  )
  const { wrapper, submit } = await filledForm(photo())
  expect(submit.element.disabled).toBe(true)
  const next = pdf()
  await wrapper.setProps({ modelValue: next })
  complete({ width: 1000, height: 1000, close })
  await flushPromises()
  expect(close).toHaveBeenCalledOnce()
  expect(encode).not.toHaveBeenCalled()
  await wrapper.get('form').trigger('submit')
  expect(vi.mocked(submitStudentVerification).mock.calls[0][0]).toBe(next)
})

it('does not send an earlier photo when a replacement is rejected', async () => {
  mockPhotoTools()
  const { wrapper, submit, start, end } = renderForm()
  await start.setValue('2026-12-01')
  await end.setValue('2027-06-30')
  const first = wrapper.get('input[capture=environment]')
  Object.defineProperty(first.element, 'files', { value: [photo()] })
  await first.trigger('change')
  await flushPromises()
  await wrapper.get('[type=checkbox]').setValue(true)
  expect(submit.element.disabled).toBe(false)
  const input = wrapper.get('input[capture=environment]')
  Object.defineProperty(input.element, 'files', {
    value: [new File([], 'empty.jpg', { type: 'image/jpeg' })],
  })
  await input.trigger('change')
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([null])
  expect(submit.element.disabled).toBe(true)
  expect(wrapper.find('[type=checkbox]').exists()).toBe(false)
  expect(wrapper.text()).toContain('Ce fichier est vide')
  await wrapper.get('form').trigger('submit')
  expect(submitStudentVerification).not.toHaveBeenCalled()
  const picker = wrapper.get('input[type=file]:not([capture])')
  const document = pdf()
  Object.defineProperty(picker.element, 'files', { value: [document] })
  await picker.trigger('change')
  expect(wrapper.text()).not.toContain('Ce fichier est vide')
  expect(submit.element.disabled).toBe(false)
  await wrapper.get('form').trigger('submit')
  expect(vi.mocked(submitStudentVerification).mock.calls[0][0]).toBe(document)
})

it('opens and enlarges the selected copy and restores focus on Escape', async () => {
  mockPhotoTools()
  const { wrapper } = await filledForm(photo())
  await wrapper.get('[type=checkbox]').setValue(true)
  const opener = wrapper
    .findAll('button')
    .find((button) => button.text().includes('Voir la version allégée'))!
  opener.element.focus()
  await opener.trigger('click')
  await flushPromises()
  const dialog = document.querySelector<HTMLElement>('[role=dialog]')!
  expect(dialog.querySelector('img')?.getAttribute('src')).toBe('blob:test-2')
  const zoom = Array.from(dialog.querySelectorAll('button')).find((button) =>
    button.textContent?.includes('Agrandir'),
  )!
  zoom.click()
  await flushPromises()
  expect(dialog.querySelector<HTMLElement>('[role=region]')?.tabIndex).toBe(0)
  expect(zoom.textContent).toContain('Ajuster à l’écran')
  document.activeElement!.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  )
  await flushPromises()
  expect(document.querySelector('[role=dialog]')).toBeNull()
  expect(document.activeElement).toBe(opener.element)
  expect(submitStudentVerification).not.toHaveBeenCalled()
})

it('blocks submission if the selected preview cannot be displayed', async () => {
  mockPhotoTools()
  const { wrapper, submit } = await filledForm(photo())
  await wrapper
    .findAll('button')
    .find((button) => button.text().includes('Voir l’original'))!
    .trigger('click')
  await flushPromises()
  document.querySelector('[role=dialog] img')!.dispatchEvent(new Event('error'))
  await flushPromises()
  expect(submit.element.disabled).toBe(true)
  expect(wrapper.text()).not.toContain('Ajouté')
  expect(document.activeElement?.textContent).toContain('Choisir un fichier')
  const errorId = document.activeElement?.getAttribute('aria-describedby')
  expect(document.getElementById(errorId!)?.textContent).toContain('Image illisible')
  await wrapper.get('form').trigger('submit')
  expect(submitStudentVerification).not.toHaveBeenCalled()
})

it('requires an explicit return to the original if the lighter copy cannot be displayed', async () => {
  mockPhotoTools()
  const original = photo()
  const { wrapper, submit } = await filledForm(original)
  await wrapper.get('[type=checkbox]').setValue(true)
  await wrapper
    .findAll('button')
    .find((button) => button.text().includes('Voir la version allégée'))!
    .trigger('click')
  await flushPromises()
  document.querySelector('[role=dialog] img')!.dispatchEvent(new Event('error'))
  await flushPromises()
  expect(submit.element.disabled).toBe(true)
  expect(document.activeElement?.textContent).toContain('Choisir l’original')
  expect(wrapper.text()).toContain('données de localisation')
  expect(submitStudentVerification).not.toHaveBeenCalled()
  ;(document.activeElement as HTMLButtonElement).click()
  await flushPromises()
  expect(wrapper.text()).toContain('Voir l’original')
  expect(wrapper.find('[type=checkbox]').exists()).toBe(false)
  await wrapper.get('form').trigger('submit')
  expect(vi.mocked(submitStudentVerification).mock.calls[0][0]).toBe(original)
})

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

it.each(['STUDENT_DOCUMENT_DETECTED', 'STUDENT_DOCUMENT_REJECTED'])(
  'announces %s once and requires a different document',
  async (code) => {
    vi.mocked(submitStudentVerification).mockRejectedValueOnce(
      new ApiError(400, 'Internal detail', code),
    )
    const { wrapper, submit } = await filledForm(pdf())
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    const instruction =
      'Ce fichier ne peut pas être accepté. Choisissez un autre document sans rouvrir celui-ci.'
    expect(wrapper.text().split(instruction)).toHaveLength(2)
    expect(
      wrapper
        .findAll('[role="alert"]')
        .map((alert) => alert.text())
        .filter(Boolean),
    ).toContain(instruction)
    expect(wrapper.text()).not.toContain('Internal detail')
    expect(wrapper.text()).not.toContain('reste sur cet appareil')
    expect(wrapper.text()).not.toContain('certificat-fictif.pdf')
    expect(submit.element.disabled).toBe(true)
    const replacement = new File(['%PDF'], 'autre.pdf', { type: 'application/pdf' })
    await wrapper.setProps({ modelValue: replacement })
    await flushPromises()
    expect(wrapper.text()).not.toContain(instruction)
    expect(submit.element.disabled).toBe(false)
    expect(submitStudentVerification).toHaveBeenCalledOnce()
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(vi.mocked(submitStudentVerification).mock.calls[1][0]).toBe(replacement)
  },
)

it.each([
  'STUDENT_DOCUMENT_SCAN_STARTING',
  'STUDENT_DOCUMENT_SCAN_UNAVAILABLE',
  'STUDENT_DOCUMENT_STORAGE_UNAVAILABLE',
  'STUDENT_DOCUMENT_BUSY',
  'STUDENT_DOCUMENT_UNAVAILABLE',
])('preserves the file for retry after %s', async (code) => {
  vi.mocked(submitStudentVerification).mockRejectedValueOnce(
    new ApiError(503, 'Internal detail', code),
  )
  const { wrapper, submit } = await filledForm(pdf())
  await wrapper.get('form').trigger('submit')
  await flushPromises()
  expect(
    wrapper
      .findAll('[role="alert"]')
      .map((alert) => alert.text())
      .filter(Boolean),
  ).toContain('Le dépôt est temporairement indisponible. Réessayez dans quelques instants.')
  expect(wrapper.text()).not.toContain('reste sur cet appareil')
  expect(wrapper.text()).toContain('certificat-fictif.pdf')
  expect(submit.element.disabled).toBe(false)
  expect(submitStudentVerification).toHaveBeenCalledOnce()
})

it('announces readiness only while the student can actually submit', async () => {
  const { wrapper, submit, start, end } = renderForm()
  const ready = 'Vous pouvez maintenant confirmer l’envoi.'
  await flushPromises()
  expect(submit.element.disabled).toBe(true)
  expect(wrapper.text()).not.toContain(ready)
  await wrapper.setProps({ modelValue: pdf() })
  await start.setValue('2026-12-01')
  expect(wrapper.text()).not.toContain(ready)
  await end.setValue('2027-06-30')
  expect(submit.element.disabled).toBe(false)
  expect(wrapper.text()).toContain(ready)
  await wrapper.setProps({ modelValue: null })
  expect(wrapper.text()).not.toContain(ready)
  expect(submitStudentVerification).not.toHaveBeenCalled()
})

function useScannerClock() {
  vi.useRealTimers()
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date('2026-12-03T11:00:00Z'))
}

it('prepares on entry and only polls until ready, without submitting the local file', async () => {
  useScannerClock()
  const check = vi.mocked(prepareStudentVerification)
  check.mockResolvedValueOnce(false)
  const { wrapper, submit, start, end } = renderForm()
  await flushPromises()
  expect(check).toHaveBeenCalledExactlyOnceWith(true, expect.any(AbortSignal))
  expect(wrapper.text()).toContain(
    'Préparation du dépôt en cours. Votre fichier reste sur cet appareil. Vous devrez confirmer l’envoi.',
  )
  const picker = wrapper.get<HTMLInputElement>('input[type="file"]')
  expect(picker.element.disabled).toBe(false)
  Object.defineProperty(picker.element, 'files', { value: [pdf()] })
  await picker.trigger('change')
  await start.setValue('2026-12-01')
  await end.setValue('2027-06-30')
  await flushPromises()
  expect(wrapper.text()).toContain('certificat-fictif.pdf')
  expect(submit.element.disabled).toBe(true)
  expect(wrapper.text()).toContain('Votre fichier reste sur cet appareil')
  await wrapper.get('form').trigger('submit')
  expect(check).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(5000)
  expect(check.mock.calls.map(([activity]) => activity)).toEqual([true, false])
  expect(wrapper.text()).toContain('Vous pouvez maintenant confirmer l’envoi.')
  expect(submit.element.disabled).toBe(false)
  expect(submitStudentVerification).not.toHaveBeenCalled()
})

it('preserves the form and focus when retrying after the Paris opening time', async () => {
  const check = vi.mocked(prepareStudentVerification)
  check.mockRejectedValueOnce(new ApiError(503, 'Closed', 'STUDENT_DOCUMENT_CLOSED'))
  const { wrapper, submit, end } = await filledForm(pdf())
  expect(wrapper.text()).toContain('de 8 h à 21 h, heure de Paris')
  expect(submit.element.disabled).toBe(true)
  const retry = wrapper.findAll('button').find((button) => button.text() === 'Réessayer')!
  retry.element.focus()
  await retry.trigger('click')
  await flushPromises()
  expect(document.activeElement?.textContent).toContain('Vous pouvez maintenant confirmer l’envoi.')
  expect(wrapper.text()).toContain('certificat-fictif.pdf')
  expect(end.element.value).toBe('2027-06-30')
  expect(submit.element.disabled).toBe(false)
  expect(submitStudentVerification).not.toHaveBeenCalled()
})

it('stops polling after three minutes and cancels outstanding requests on unmount', async () => {
  useScannerClock()
  const check = vi.mocked(prepareStudentVerification).mockResolvedValue(false)
  const { wrapper } = await filledForm(pdf())
  await vi.advanceTimersByTimeAsync(180_000)
  expect(check.mock.calls[0][1].aborted).toBe(true)
  expect(wrapper.text()).toContain(
    'Le dépôt est temporairement indisponible. Réessayez dans quelques instants.',
  )
  const count = check.mock.calls.length
  await vi.advanceTimersByTimeAsync(60_000)
  expect(check).toHaveBeenCalledTimes(count)
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'Réessayer')!
    .trigger('click')
  wrapper.unmount()
  expect(check.mock.calls.at(-1)![1].aborted).toBe(true)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(check).toHaveBeenCalledTimes(count + 1)
  expect(submitStudentVerification).not.toHaveBeenCalled()
})

it('requires a new confirmation after the scanner sleeps during a school change', async () => {
  useScannerClock()
  const check = vi.mocked(prepareStudentVerification)
  const { wrapper } = await filledForm(pdf())
  await wrapper.setProps({
    replacement: { id: 'education-test', title: 'School', school: null, services: [] },
  })
  await wrapper.get('form').trigger('submit')
  const send = () =>
    wrapper.findAll('button').find((button) => button.text() === 'Envoyer le justificatif')!
  check.mockResolvedValueOnce(false)
  await send().trigger('click')
  await flushPromises()
  expect(send().element.disabled).toBe(true)
  expect(wrapper.text()).toContain('Votre fichier reste sur cet appareil')
  expect(wrapper.text()).toContain('Vous devrez confirmer l’envoi.')
  await vi.advanceTimersByTimeAsync(5000)
  expect(send().element.disabled).toBe(false)
  expect(wrapper.text()).toContain('Vous pouvez maintenant confirmer l’envoi.')
  expect(submitStudentVerification).not.toHaveBeenCalled()
  await send().trigger('click')
  await flushPromises()
  expect(submitStudentVerification).toHaveBeenCalledOnce()
})

it('discards a late readiness reply after the chosen document changes', async () => {
  const { wrapper } = await filledForm(pdf())
  let ready!: (value: boolean) => void
  vi.mocked(prepareStudentVerification).mockReturnValueOnce(
    new Promise((resolve) => {
      ready = resolve
    }),
  )
  await wrapper.get('form').trigger('submit')
  await wrapper.setProps({ modelValue: pdf() })
  ready(true)
  await flushPromises()
  expect(submitStudentVerification).not.toHaveBeenCalled()
})
