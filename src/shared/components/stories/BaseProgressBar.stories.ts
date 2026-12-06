import type { Meta, StoryObj } from '@storybook/vue3'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseProgressBar from '@/shared/components/BaseProgressBar.vue'

const meta = {
  title: 'Shared/BaseProgressBar',
  component: BaseProgressBar,
  tags: ['autodocs'],
  args: { value: 50 },
  argTypes: {
    value: { name: 'Valeur (%)', control: { type: 'range', min: -20, max: 120, step: 1 } },
  },
  decorators: [() => ({ template: '<div class="w-full max-w-sm p-epolia-md"><story /></div>' })],
  parameters: {
    docs: {
      description: {
        component: [
          'Barre de progression de 0 à 100 %. Une seule prop, `value` : une valeur hors limites est ramenée à 0 ou 100. La barre est **décorative** (`aria-hidden`) : le texte placé à côté porte l’information (étape d’un parcours, complétude, avancement d’un envoi…). Mouvement réduit et mode contraste forcé pris en charge. Utilisée par BaseStepper.',
          'Exemple de composition :',
          '```vue\n<p>{{ label }} : {{ percent }} %</p>\n<BaseProgressBar :value="percent" />\n```',
        ].join('\n\n'),
      },
    },
  },
} satisfies Meta<typeof BaseProgressBar>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { name: 'À moitié' }
export const Empty: Story = { name: 'Vide', args: { value: 0 } }
export const Full: Story = { name: 'Pleine', args: { value: 100 } }
export const OutOfRange: Story = { name: 'Valeur hors limites', args: { value: 120 } }

export const Composition: Story = {
  name: 'Exemple de composition',
  args: { value: 40 },
  argTypes: { value: { control: { type: 'range', min: 0, max: 100, step: 1 } } },
  render: (args) => ({
    components: { BaseCard, BaseProgressBar },
    setup: () => ({ args }),
    template: `
      <BaseCard>
        <p class="text-epolia-body-small font-semibold">Progression : {{ args.value }} %</p>
        <BaseProgressBar :value="args.value" />
        <p class="text-epolia-body-small text-epolia-text-secondary">
          Le texte au-dessus est fourni par l’écran : la barre ne fait qu’illustrer la valeur.
        </p>
      </BaseCard>
    `,
  }),
}
