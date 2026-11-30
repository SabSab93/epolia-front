import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CategoryIcon from '~icons/material-symbols/category'
import ComputerIcon from '~icons/material-symbols/laptop-mac'
import DesignIcon from '~icons/material-symbols/draw'
import DocumentIcon from '~icons/material-symbols/description'
import PaletteIcon from '~icons/material-symbols/palette'
import TextileIcon from '~icons/material-symbols/checkroom'
import ServiceDomainIcon from '@/domains/services/components/ServiceDomainIcon.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'

describe('ServiceDomainIcon', () => {
  it('uses the stable web domain ID across changes to its display label', async () => {
    const wrapper = mount(ServiceDomainIcon, {
      props: {
        domainId: 'catalogue:Web et projets numériques personnels',
        label: 'Sites web et publication en ligne',
      },
      attrs: { class: 'text-epolia-primary' },
    })

    expect(wrapper.getComponent(BaseIcon).props('icon')).toBe(ComputerIcon)
    await wrapper.setProps({ label: 'Photographie et souvenirs' })
    expect(wrapper.getComponent(BaseIcon).props('icon')).toBe(ComputerIcon)
    expect(wrapper.attributes('aria-hidden')).toBe('true')
    expect(wrapper.attributes('aria-label')).toBeUndefined()
    expect(wrapper.classes()).toContain('text-epolia-primary')
  })

  it.each([
    { domainId: 'catalogue:beaute-maquillage', icon: PaletteIcon },
    { domainId: 'catalogue:classement-numerique', icon: DocumentIcon },
    { domainId: 'catalogue:creation-numerique-3d', icon: DesignIcon },
    { domainId: 'catalogue:decoration-interieure', icon: PaletteIcon },
    { domainId: 'catalogue:style-vestimentaire', icon: TextileIcon },
  ])('uses the specific icon for $domainId', ({ domainId, icon }) => {
    const wrapper = mount(ServiceDomainIcon, { props: { domainId } })

    expect(wrapper.getComponent(BaseIcon).props('icon')).toBe(icon)
  })

  it('keeps the icon for a historical domain UUID', () => {
    const wrapper = mount(ServiceDomainIcon, {
      props: { domainId: '65aa6725-3216-47a7-b1c8-0dad9b38ca4f' },
    })

    expect(wrapper.getComponent(BaseIcon).props('icon')).toBe(ComputerIcon)
  })

  it('uses the generic icon for an unknown ID even if the label is familiar', () => {
    const wrapper = mount(ServiceDomainIcon, {
      props: { domainId: 'catalogue:inconnu', label: 'Photographie et souvenirs' },
    })

    expect(wrapper.getComponent(BaseIcon).props('icon')).toBe(CategoryIcon)
  })
})
