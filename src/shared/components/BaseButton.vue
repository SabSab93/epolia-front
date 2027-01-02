<template>
  <Primitive
    :as="destination ? RouterLink : 'button'"
    v-bind="destination ? { to: destination } : { type, disabled: disabled || loading }"
    :aria-busy="loading || undefined"
    :class="
      cn(
        buttonVariants({ variant }),
        !loading &&
          (variant === 'tertiary'
            ? 'disabled:text-epolia-text-secondary'
            : 'disabled:border-epolia-input-disabled-border disabled:bg-epolia-input-disabled disabled:text-epolia-text-secondary'),
        props.class,
      )
    "
  >
    <!-- While loading, the spinner takes the icon's place so the label does not move. -->
    <BaseLoader v-if="loading && !spinnerOnRight()" decorative inherit-color class="shrink-0" />
    <slot v-else-if="!loading" name="icon-left" />
    <span class="min-w-0">{{ label }}</span>
    <BaseLoader v-if="loading && spinnerOnRight()" decorative inherit-color class="shrink-0" />
    <slot v-else-if="!loading" name="icon-right" />
  </Primitive>
</template>

<script setup lang="ts">
import { cva, type VariantProps } from 'class-variance-authority'
import { Primitive } from 'reka-ui'
import { computed, useSlots, type HTMLAttributes } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { cn } from '@/shared/lib/utils'
import BaseLoader from '@/shared/components/BaseLoader.vue'

const buttonVariants = cva('base-button rounded-epolia border border-solid', {
  variants: {
    variant: {
      primary:
        'border-epolia-primary bg-epolia-primary text-epolia-primary-text hover:bg-epolia-primary-hover active:bg-epolia-primary-active',
      secondary:
        'border-epolia-primary bg-epolia-page text-epolia-primary hover:bg-epolia-secondary-hover active:bg-epolia-secondary-active',
      tertiary:
        'border-transparent bg-transparent text-epolia-primary hover:text-epolia-primary-hover active:text-epolia-primary-active',
      // Status variants: filled like primary. Colors live in main.css.
      danger:
        'border-epolia-danger bg-epolia-danger text-epolia-primary-text hover:bg-epolia-danger-hover active:bg-epolia-danger-active',
      info: 'border-epolia-info bg-epolia-info text-epolia-primary-text hover:bg-epolia-info-hover active:bg-epolia-info-active',
      warning:
        'border-epolia-warning bg-epolia-warning text-epolia-primary-text hover:bg-epolia-warning-hover active:bg-epolia-warning-active',
    },
  },
  defaultVariants: { variant: 'primary' },
})

const props = withDefaults(
  defineProps<{
    label: string
    to?: RouteLocationRaw
    variant?: NonNullable<VariantProps<typeof buttonVariants>['variant']>
    type?: 'button' | 'submit' | 'reset'
    disabled?: boolean
    loading?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { to: undefined, type: 'button', variant: 'primary', disabled: false, loading: false, class: '' },
)

// An unavailable action must not expose a navigable link.
const destination = computed(() => (props.disabled || props.loading ? undefined : props.to))

// Without an icon, or with a left icon, the spinner stays on the left.
// Slots are not reactive. A computed would miss an icon added after the first render.
const slots = useSlots()
const spinnerOnRight = () => Boolean(slots['icon-right']) && !slots['icon-left']
</script>

<style scoped>
/* Parent utility classes can still override these shared styles. */
@layer components {
  .base-button {
    display: inline-flex;
    min-height: 3rem;
    min-width: 3rem;
    max-width: 100%;
    align-items: center;
    justify-content: center;
    gap: var(--spacing-epolia-xs);
    padding: var(--spacing-epolia-sm) var(--spacing-epolia-md);
    font-size: var(--text-epolia-body);
    font-weight: 600;
    line-height: var(--text-epolia-body--line-height);
    white-space: normal;
    overflow-wrap: break-word;
    touch-action: manipulation;
    transition-property:
      color, background-color, border-color, outline-color, text-decoration-color, fill, stroke;
    transition-duration: 150ms;
    transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  }

  .base-button:focus-visible {
    outline: 2px solid transparent;
    outline-offset: 2px;
    box-shadow:
      0 0 0 2px var(--color-epolia-page),
      0 0 0 4px var(--color-epolia-focus);
  }

  .base-button:active {
    transition-property: none;
  }

  .base-button:disabled {
    pointer-events: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .base-button {
      transition-property: none;
    }
  }
}
</style>
