import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BaseUpload from '@/shared/components/BaseUpload.vue'

enableAutoUnmount(afterEach)

function renderUpload() {
  const wrapper = mount(BaseUpload, {
    props: {
      label: 'Choisir un fichier',
      formats: [{ mimeType: 'application/pdf', label: 'PDF' }],
      maxSizeBytes: 4,
    },
  })
  const input = wrapper.get<HTMLInputElement>('input[type="file"]')

  async function choose(file?: File) {
    Object.defineProperty(input.element, 'files', { configurable: true, value: file ? [file] : [] })
    await input.trigger('change')
  }

  return { wrapper, input, choose }
}

describe('BaseUpload', () => {
  it('ouvre le sélecteur et transmet le fichier valide sans l’envoyer', async () => {
    const { wrapper, input, choose } = renderUpload()
    const open = vi.spyOn(input.element, 'click')
    const file = new File(['%PDF'], 'exemple.pdf', { type: 'application/pdf' })

    await wrapper.get('button').trigger('click')
    expect(open).toHaveBeenCalledOnce()
    expect(input.attributes('accept')).toBe('application/pdf')
    await choose(file)
    await choose()
    expect(wrapper.emitted('select')).toEqual([[file]])
  })

  it('refuse un format non autorisé et associe le message au bouton', async () => {
    const { wrapper, choose } = renderUpload()
    await choose(new File(['abc'], 'notes.txt', { type: 'text/plain' }))
    const error = wrapper.get('[role="alert"]')
    expect(error.text()).toContain('PDF')
    expect(wrapper.get('button').attributes('aria-describedby')).toBe(error.attributes('id'))
    expect(wrapper.emitted('select')).toBeUndefined()
    expect(wrapper.emitted('invalid')).toEqual([[]])
  })

  it('refuse les fichiers vides ou trop lourds puis accepte une nouvelle sélection', async () => {
    const { wrapper, choose } = renderUpload()
    await choose(new File([], 'vide.pdf', { type: 'application/pdf' }))
    expect(wrapper.get('[role="alert"]').text()).toContain('vide')
    await choose(new File(['12345'], 'grand.pdf', { type: 'application/pdf' }))
    expect(wrapper.get('[role="alert"]').text()).toContain('4 o maximum')
    const file = new File(['1234'], 'ok.pdf', { type: 'application/pdf' })
    await choose(file)
    expect(wrapper.get('[role="alert"]').text()).toBe('')
    expect(wrapper.emitted('select')).toEqual([[file]])
  })
})
