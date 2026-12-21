<template>
  <main
    ref="content"
    class="epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text outline-none [--epolia-screen-block:var(--spacing-epolia-md)]"
    tabindex="-1"
    aria-labelledby="recovery-title"
  >
    <div class="mx-auto flex max-w-md flex-col gap-epolia-lg">
      <header class="flex flex-col gap-epolia-md">
        <div class="grid grid-cols-[3rem_minmax(0,1fr)_3rem] items-center">
          <BaseButton
            :label="backLabel"
            :disabled="busy"
            variant="tertiary"
            class="size-12 p-0 [&>span]:sr-only"
            @click="$emit('back')"
          >
            <template #icon-left><img :src="backIcon" alt="" /></template>
          </BaseButton>
          <p class="text-center font-epolia-heading text-epolia-title-sm font-semibold">
            {{ pageTitle }}
          </p>
        </div>
        <div
          class="grid size-16 place-items-center rounded-full bg-epolia-secondary-active text-epolia-primary"
        >
          <BaseIcon :icon="icon" class="size-8" />
        </div>
        <div class="flex flex-col gap-epolia-xs">
          <BaseTitle id="recovery-title" level="h1" class="text-balance">{{ title }}</BaseTitle>
          <p class="wrap-anywhere text-epolia-body-small text-epolia-text-secondary">
            <slot name="description" />
          </p>
        </div>
      </header>
      <slot />
    </div>
  </main>
</template>
<script setup lang="ts">
import { onMounted, useTemplateRef, watch, type Component } from 'vue'
import backIcon from '@/assets/svg/back.svg'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'

const props = defineProps<{
  pageTitle: string
  title: string
  backLabel: string
  icon: Component
  busy: boolean
}>()
defineEmits<{ back: [] }>()
const content = useTemplateRef('content')
function focusContent() {
  content.value?.focus()
}
onMounted(focusContent)
watch(() => props.title, focusContent, { flush: 'post' })
</script>
