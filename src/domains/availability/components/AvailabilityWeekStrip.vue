<template>
  <section class="flex flex-col gap-epolia-xs" :aria-label="`Semaine du ${weekRange}`">
    <div class="flex items-center justify-between gap-epolia-xs">
      <button
        type="button"
        class="week-nav"
        aria-label="Semaine précédente"
        @click="emit('select', addDays(selected, -7))"
      >
        <BaseIcon :icon="IconChevronLeft" />
      </button>
      <p class="text-center font-semibold" aria-live="polite">{{ weekRange }}</p>
      <button
        type="button"
        class="week-nav"
        aria-label="Semaine suivante"
        @click="emit('select', addDays(selected, 7))"
      >
        <BaseIcon :icon="IconChevronRight" />
      </button>
    </div>
    <ul class="grid grid-cols-7 gap-epolia-2xs">
      <li v-for="day in days" :key="day.key" class="flex min-w-0">
        <button
          type="button"
          class="week-day"
          :class="{ 'week-day-selected': day.selected, 'week-day-today': day.today }"
          :aria-pressed="day.selected"
          :aria-label="day.label"
          @click="emit('select', day.date)"
        >
          <span aria-hidden="true" class="text-epolia-body-small text-epolia-text-secondary">{{
            day.letter
          }}</span>
          <span aria-hidden="true" class="week-day-number">{{ day.date.getDate() }}</span>
          <span aria-hidden="true" class="week-day-dot" :class="{ invisible: !day.hasSlots }" />
        </button>
      </li>
    </ul>
    <BaseButton
      v-if="!showsToday"
      class="self-end"
      variant="tertiary"
      label="Aujourd’hui"
      @click="emit('select', today)"
    />
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import IconChevronLeft from '~icons/material-symbols/chevron-left'
import IconChevronRight from '~icons/material-symbols/chevron-right'
import { addDays, dayKey, dayLabel, startOfWeek } from '@/domains/availability/availabilityDates'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'

const props = defineProps<{
  selected: Date
  today: Date
  /** Local days (YYYY-MM-DD) that have at least one slot. */
  daysWithSlots: ReadonlySet<string>
}>()
const emit = defineEmits<{ select: [day: Date] }>()

const letters = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const monday = computed(() => startOfWeek(props.selected))
const showsToday = computed(() => dayKey(startOfWeek(props.today)) === dayKey(monday.value))

const days = computed(() =>
  letters.map((letter, index) => {
    const date = addDays(monday.value, index)
    const key = dayKey(date)
    const hasSlots = props.daysWithSlots.has(key)
    return {
      date,
      key,
      letter,
      hasSlots,
      selected: key === dayKey(props.selected),
      today: key === dayKey(props.today),
      // The dot is visual only: the name says it too.
      label: `${dayLabel(date)}${key === dayKey(props.today) ? ', aujourd’hui' : ''}${hasSlots ? ', avec des créneaux' : ''}`,
    }
  }),
)

const shortDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
const weekRange = computed(
  () => `${shortDate.format(monday.value)} au ${shortDate.format(addDays(monday.value, 6))}`,
)
</script>

<style scoped>
@layer components {
  .week-nav {
    display: grid;
    place-items: center;
    min-width: 3rem;
    min-height: 3rem;
    border-radius: var(--radius-epolia);
    color: var(--color-epolia-primary);
  }

  /* The whole column is the touch target; the number sits in a circle. */
  .week-day {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    gap: var(--spacing-epolia-2xs);
    min-width: 0;
    min-height: 3rem;
    padding-block: var(--spacing-epolia-2xs);
    border-radius: var(--radius-epolia);
    color: var(--color-epolia-text);
  }

  .week-day-number {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border: 1px solid var(--color-epolia-border);
    border-radius: 50%;
    background: var(--color-epolia-page);
  }

  .week-day-today .week-day-number {
    border-color: var(--color-epolia-primary);
    font-weight: 600;
  }

  .week-day-selected .week-day-number {
    border-color: var(--color-epolia-primary);
    background: var(--color-epolia-primary);
    color: var(--color-epolia-primary-text);
    font-weight: 600;
  }

  .week-day-dot {
    width: 0.375rem;
    height: 0.375rem;
    border-radius: 50%;
    background: var(--color-epolia-primary);
  }

  .week-nav:focus-visible,
  .week-day:focus-visible {
    outline: 2px solid var(--color-epolia-focus);
    outline-offset: 2px;
  }

  @media (forced-colors: active) {
    .week-day-selected .week-day-number {
      text-decoration: underline;
    }
  }
}
</style>
