<template>
  <RadioGroupRoot
    :model-value="choice ?? ''"
    :aria-label="label"
    :disabled="disabled"
    orientation="horizontal"
    class="relative grid min-w-0 grid-cols-2 gap-epolia-2xs rounded-epolia bg-epolia-secondary-hover p-epolia-2xs"
    @update:model-value="choice = String($event)"
  >
    <div
      v-if="selectedIndex >= 0"
      aria-hidden="true"
      class="pointer-events-none absolute inset-epolia-2xs grid grid-cols-2 gap-epolia-2xs"
    >
      <span
        class="rounded-epolia transition-transform duration-200 ease-out motion-reduce:transition-none"
        :class="[
          selectionDisabled ? 'bg-epolia-input-disabled' : 'bg-epolia-primary',
          selectedIndex === 1 && 'toggle-indicator-end',
        ]"
      />
    </div>
    <RadioGroupItem
      v-for="option in options"
      :key="option.value"
      v-slot="{ checked, disabled: itemDisabled }"
      :value="option.value"
      :disabled="option.disabled"
      as-child
    >
      <BaseButton
        :label="option.label"
        variant="tertiary"
        :disabled="itemDisabled"
        class="relative min-w-0 px-epolia-2xs py-epolia-xs text-epolia-body-small font-normal focus-visible:z-10 forced-colors:aria-checked:underline"
        :class="
          checked &&
          !itemDisabled &&
          'text-epolia-primary-text hover:text-epolia-primary-text active:text-epolia-primary-text'
        "
      />
    </RadioGroupItem>
  </RadioGroupRoot>
</template>

<script setup lang="ts">
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { computed } from 'vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import type { SelectOption } from '@/shared/models/types/selectOption.type'

const props = withDefaults(
  defineProps<{
    label: string
    options: readonly [SelectOption, SelectOption]
    disabled?: boolean
  }>(),
  { disabled: false },
)

const choice = defineModel<string>()
const selectedIndex = computed(() => props.options.findIndex(({ value }) => value === choice.value))
const selectionDisabled = computed(
  () => props.disabled || props.options[selectedIndex.value]?.disabled,
)
</script>

<style scoped>
.toggle-indicator-end {
  translate: calc(100% + var(--spacing-epolia-2xs));
}

.toggle-indicator-end:dir(rtl) {
  translate: calc(-100% - var(--spacing-epolia-2xs));
}
</style>
