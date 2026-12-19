import type { Meta, StoryObj } from '@storybook/vue3'
import { useArgs } from 'storybook/preview-api'
import BaseToggleChoice from '@/shared/components/BaseToggleChoice.vue'

const meta = {
  title: 'Shared/BaseToggleChoice',
  component: BaseToggleChoice,
  tags: ['autodocs'],
  args: {
    label: 'Type de tarif',
    options: [
      { value: 'HOURLY', label: 'À l’heure' },
      { value: 'FIXED', label: 'Forfait' },
    ],
    modelValue: 'HOURLY',
  },
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'Choix exclusif entre deux options. Sélectionnez une option au clic ou avec les flèches du clavier.',
      },
    },
  },
  render: (args) => {
    const [, updateArgs] = useArgs()
    return {
      components: { BaseToggleChoice },
      setup: () => ({ args, select: (modelValue: string) => updateArgs({ modelValue }) }),
      template:
        '<div class="w-52 max-w-full"><BaseToggleChoice v-bind="args" @update:model-value="select" /></div>',
    }
  },
} satisfies Meta<typeof BaseToggleChoice>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { name: 'À l’heure ou au forfait' }
export const Disabled: Story = { name: 'Désactivé', args: { disabled: true } }

export const ExtraSmall: Story = {
  name: 'Profil actif (XS)',
  args: {
    size: 'xs',
    label: 'Profil actif',
    options: [
      { value: 'STUDENT', label: 'Étudiant' },
      { value: 'CUSTOMER', label: 'Particulier' },
    ],
    modelValue: 'STUDENT',
  },
}
