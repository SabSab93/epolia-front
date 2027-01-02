<template>
  <p v-if="message.content === null" :class="[shape, 'italic']">Message retiré</p>
  <ContextMenuRoot v-else v-model:open="open" :press-open-delay="550">
    <ContextMenuTrigger as-child>
      <button
        :id="'body-' + message.id"
        ref="trigger"
        type="button"
        dir="auto"
        aria-haspopup="menu"
        :aria-describedby="'time-' + message.id"
        :aria-expanded="open"
        class="min-h-12 cursor-pointer text-start select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-epolia-focus"
        :class="shape"
        @pointerdown="touch = $event.pointerType !== 'mouse'"
        @click="activate"
      >
        {{ message.content }}
      </button>
    </ContextMenuTrigger>
    <ContextMenuPortal v-if="open">
      <ContextMenuContent
        aria-label="Actions du message"
        :reference="trigger ?? undefined"
        side="top"
        :side-offset="8"
        :align="message.mine ? 'end' : 'start'"
        prioritize-position
        sticky="always"
        :collision-padding="12"
        class="z-50 grid max-h-[calc(100dvh-1.5rem)] w-40 max-w-[calc(100vw-1.5rem)] overflow-y-auto gap-epolia-xs rounded-2xl border border-epolia-border bg-epolia-surface p-epolia-xs text-epolia-text shadow-lg"
        @close-auto-focus.prevent="restoreFocus"
      >
        <ContextMenuItem ref="copyAction" :class="action" @select="emit('copy', message.content)">
          <BaseIcon :icon="CopyIcon" :size="20" />Copier
        </ContextMenuItem>
        <ContextMenuItem
          v-if="canWithdraw"
          :class="action"
          class="text-epolia-error"
          :disabled="disabled"
          @select="withdrawing = true"
        >
          <BaseIcon :icon="DeleteIcon" :size="20" />Retirer
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenuPortal>
  </ContextMenuRoot>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuPortal,
  ContextMenuRoot,
  ContextMenuTrigger,
} from 'reka-ui'
import CopyIcon from '~icons/material-symbols/content-copy-rounded'
import DeleteIcon from '~icons/material-symbols/delete-outline-rounded'
import type { IMessageDto } from '@/domains/messaging/models/dtos/message.dto'
import BaseIcon from '@/shared/components/BaseIcon.vue'

const props = defineProps<{ message: IMessageDto; canWithdraw: boolean; disabled: boolean }>()
const emit = defineEmits<{ copy: [content: string]; withdraw: [] }>()
const shape = computed(() => [
  'min-w-12 max-w-full rounded-2xl px-epolia-md py-epolia-sm whitespace-pre-wrap wrap-anywhere',
  props.message.mine
    ? 'rounded-br-sm bg-epolia-primary text-epolia-primary-text'
    : 'rounded-bl-sm bg-epolia-secondary-hover text-epolia-text',
])
const action =
  'flex min-h-12 cursor-pointer items-center gap-epolia-sm rounded-xl px-epolia-sm data-highlighted:bg-epolia-secondary-hover focus-visible:outline-2 focus-visible:outline-epolia-focus data-disabled:opacity-60'
const trigger = useTemplateRef('trigger')
const open = defineModel<boolean>('open', { required: true })
const copyAction = useTemplateRef<InstanceType<typeof ContextMenuItem>>('copyAction')
const touch = ref(false)
const withdrawing = ref(false)

// Keep keyboard navigation inside the menu when the withdrawal deadline passes.
watch(
  () => props.canWithdraw,
  (allowed) => {
    if (!allowed && open.value) copyAction.value?.$el.focus({ preventScroll: true })
  },
)

function activate(event: globalThis.MouseEvent) {
  // Reka handles a held touch. Ignore the click browsers synthesize after a tap.
  // Keyboard and assistive activation have no click count.
  if (!touch.value || event.detail === 0) open.value = true
}

function restoreFocus() {
  const button = trigger.value
  if (!button) return
  if (!withdrawing.value) {
    button.focus({ preventScroll: true })
    return
  }
  withdrawing.value = false
  // The confirmation needs a stable return target if the bubble disappears.
  button.closest('li')?.focus({ preventScroll: true })
  emit('withdraw')
}
</script>
