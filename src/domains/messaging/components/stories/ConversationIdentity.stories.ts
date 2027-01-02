import type { Meta, StoryObj } from '@storybook/vue3'
import portrait from '@/assets/images/avatar-camille-demo.webp'
import ConversationIdentity from '@/domains/messaging/components/ConversationIdentity.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BackIcon from '~icons/material-symbols/arrow-back-rounded'
import ClockIcon from '~icons/material-symbols/schedule-rounded'
import ConversationRow from '@/domains/messaging/components/ConversationRow.vue'

const meta = {
  title: 'Messagerie/Interlocuteur',
  id: 'conversation-identity',
  component: ConversationIdentity,
  parameters: { layout: 'fullscreen' },
  args: { firstName: 'Rose', photoSrc: portrait },
  argTypes: {
    firstName: { name: 'Prénom' },
    photoSrc: { control: false },
    heading: { control: false },
  },
  render: (args) => ({
    components: { ConversationRow, ConversationIdentity, BaseIcon },
    setup: () => ({ args, BackIcon, ClockIcon, updatedAt: new Date().toISOString() }),
    template: `
      <div class="mx-auto grid max-w-md gap-epolia-lg p-epolia-md text-epolia-text">
        <p class="text-epolia-body-small text-epolia-text-secondary">Aperçu avec un profil fictif</p>
        <section class="grid gap-epolia-sm">
          <h2 class="text-epolia-title-sm font-bold">Dans Messages</h2>
          <div class="flex items-center py-epolia-md">
            <ConversationRow v-bind="args" :updated-at="updatedAt" :preview="{withdrawn:false,mine:true,text:'Merci, à demain pour le cours de piano !'}" />
          </div>
        </section>
        <section class="grid gap-epolia-sm">
          <h2 class="text-epolia-title-sm font-bold">Dans la conversation</h2>
          <div class="grid grid-cols-[3rem_minmax(0,1fr)_3rem] items-center gap-epolia-xs border-b border-epolia-border py-epolia-xs">
            <BaseIcon :icon="BackIcon" class="justify-self-center text-epolia-primary" />
            <ConversationIdentity v-bind="args" heading />
            <BaseIcon :icon="ClockIcon" class="justify-self-center text-epolia-primary" />
          </div>
        </section>
      </div>`,
  }),
} satisfies Meta<typeof ConversationIdentity>

export default meta
export const Portrait: StoryObj<typeof meta> = { name: 'Photo de démonstration' }
export const Initial: StoryObj<typeof meta> = { name: 'Sans photo', args: { photoSrc: undefined } }
export const Hidden: StoryObj<typeof meta> = { name: 'Identité masquée', args: { firstName: null } }
