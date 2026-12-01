import { ref } from 'vue'
import type { Meta, StoryObj } from '@storybook/vue3'
import AvailabilityWeekStrip from '@/domains/availability/components/AvailabilityWeekStrip.vue'

const today = new Date(2026, 11, 2)

const meta = {
  title: 'Disponibilités/Semaine',
  id: 'disponibilites-semaine',
  component: AvailabilityWeekStrip,
  args: { selected: today, today, daysWithSlots: new Set(['2026-12-01', '2026-12-02']) },
  render: (args) => ({
    components: { AvailabilityWeekStrip },
    setup() {
      return { args, selected: ref(args.selected) }
    },
    template: `
      <div class="mx-auto max-w-md bg-epolia-page p-epolia-md">
        <AvailabilityWeekStrip
          :selected="selected"
          :today="args.today"
          :days-with-slots="args.daysWithSlots"
          @select="selected = $event"
        />
      </div>`,
  }),
} satisfies Meta<typeof AvailabilityWeekStrip>

export default meta
export const Semaine: StoryObj<typeof meta> = {}
