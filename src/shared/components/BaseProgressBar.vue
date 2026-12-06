<template>
  <div class="base-progress-bar" aria-hidden="true">
    <div class="base-progress-bar-fill" :style="{ inlineSize: `${percent}%` }" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

// Decorative: the text next to the bar carries the information.
const props = defineProps<{ value: number }>()

const percent = computed(() =>
  Number.isNaN(props.value) ? 0 : Math.min(100, Math.max(0, props.value)),
)
</script>

<style scoped>
@layer components {
  .base-progress-bar {
    block-size: 0.375rem;
    overflow: hidden;
    border-radius: 0.1875rem;
    background: var(--color-epolia-border);
  }

  .base-progress-bar-fill {
    block-size: 100%;
    border-radius: inherit;
    background: var(--color-epolia-primary);
    transition: inline-size 200ms cubic-bezier(0.4, 0, 0.2, 1);
  }

  @media (prefers-reduced-motion: reduce) {
    .base-progress-bar-fill {
      transition: none;
    }
  }

  @media (forced-colors: active) {
    .base-progress-bar {
      border: 1px solid CanvasText;
      background: Canvas;
    }

    .base-progress-bar-fill {
      background: Highlight;
    }
  }
}
</style>
