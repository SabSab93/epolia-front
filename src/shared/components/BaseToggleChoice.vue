<template>
  <RadioGroupRoot
    :model-value="choice ?? ''"
    :aria-label="label"
    :disabled="disabled"
    orientation="horizontal"
    :data-size="size"
    class="relative grid min-w-0 grid-cols-2 gap-epolia-2xs"
    :class="
      size === 'xs'
        ? 'px-0.5 before:absolute before:inset-x-0 before:inset-y-1 before:rounded-full before:bg-epolia-secondary-hover'
        : 'rounded-epolia bg-epolia-secondary-hover p-epolia-2xs'
    "
    @update:model-value="choice = String($event)"
  >
    <div
      v-if="selectedIndex >= 0"
      aria-hidden="true"
      class="pointer-events-none absolute grid grid-cols-2 gap-epolia-2xs"
      :class="size === 'xs' ? 'inset-x-0.5 inset-y-1.5' : 'inset-epolia-2xs'"
    >
      <span
        class="transition-transform duration-200 ease-out motion-reduce:transition-none"
        :class="[
          size === 'xs' ? 'rounded-full' : 'rounded-epolia',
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
        class="relative min-w-0 px-epolia-2xs py-epolia-xs font-normal focus-visible:z-10 forced-colors:aria-checked:underline"
        :class="[
          size === 'xs' ? 'min-h-11 rounded-full text-xs' : 'text-epolia-body-small',
          checked &&
            !itemDisabled &&
            'text-epolia-primary-text hover:text-epolia-primary-text active:text-epolia-primary-text',
        ]"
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
    size?: 'default' | 'xs'
    disabled?: boolean
  }>(),
  { disabled: false, size: 'default' },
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
