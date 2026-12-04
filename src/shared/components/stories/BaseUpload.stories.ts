import { ref } from 'vue'
import type { Meta, StoryObj } from '@storybook/vue3'
import BaseUpload from '@/shared/components/BaseUpload.vue'

const meta = {
  title: 'Shared/BaseUpload',
  component: BaseUpload,
  tags: ['autodocs'],
  args: {
    label: 'Choisir un fichier',
    formats: [
      { mimeType: 'application/pdf', label: 'PDF' },
      { mimeType: 'image/jpeg', label: 'JPG' },
      { mimeType: 'image/png', label: 'PNG' },
    ],
    maxSizeBytes: 10_000_000,
  },
  render: (args) => ({
    components: { BaseUpload },
    setup: () => ({ args, selection: ref<File | null>(null) }),
    template: `
      <div class="flex max-w-md flex-col gap-epolia-xs p-epolia-md">
        <BaseUpload v-bind="args" @select="selection = $event" />
        <p v-if="selection" role="status" class="break-words text-epolia-body-small">
          {{ selection.name }}
        </p>
      </div>
    `,
  }),
} satisfies Meta<typeof BaseUpload>

export default meta
type Story = StoryObj<typeof meta>

export const SelectDocument: Story = { name: 'Choisir un fichier' }
