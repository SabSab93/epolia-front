<template>
  <form
    class="grid grid-cols-1 gap-epolia-2xs border-t border-epolia-border pt-epolia-sm"
    aria-label="Nouveau message"
    @submit.prevent="submit"
  >
    <div class="flex items-end gap-epolia-xs">
      <label for="message" class="sr-only">Écrire un message</label>
      <textarea
        id="message"
        ref="field"
        v-model="draft"
        rows="1"
        aria-describedby="message-limit"
        :aria-invalid="tooLong || undefined"
        :readonly="sending"
        placeholder="Écrire un message"
        class="min-h-12 max-h-[22dvh] min-w-0 flex-1 resize-none wrap-anywhere rounded-3xl border border-epolia-placeholder bg-epolia-page px-epolia-md py-epolia-sm text-base leading-[1.375rem] text-epolia-text placeholder:text-epolia-placeholder epolia-field aria-invalid:not-focus:border-epolia-error aria-invalid:[--field-active:var(--color-epolia-error)] [field-sizing:content]"
        @keydown="shortcut"
      />
      <BaseButton
        type="submit"
        label="Envoyer"
        title="Envoyer"
        :loading="sending"
        :disabled="disabled || !valid"
        class="size-12 shrink-0 rounded-full p-0 [&>span]:sr-only"
      >
        <template #icon-left><BaseIcon :icon="SendIcon" /></template>
      </BaseButton>
    </div>
    <p
      id="message-limit"
      :class="[
        'text-right text-epolia-body-small',
        count < 1800 && 'sr-only',
        tooLong ? 'text-epolia-error' : 'text-epolia-text-secondary',
      ]"
    >
      <span v-if="tooLong" role="alert" class="block">Raccourcissez votre message.</span
      >{{ count }} / 2 000 caractères
    </p>
  </form>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import SendIcon from '~icons/material-symbols/arrow-upward-rounded'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'

const draft = defineModel<string>({ required: true })
const props = defineProps<{ sending: boolean; disabled: boolean }>()
const emit = defineEmits<{ send: [] }>()
const field = useTemplateRef<globalThis.HTMLTextAreaElement>('field')
const count = computed(() => Array.from(draft.value).length)
const tooLong = computed(() => count.value > 2000)
const valid = computed(() => !tooLong.value && !!draft.value.trim())

function submit() {
  if (!valid.value || props.sending || props.disabled) return
  field.value?.focus({ preventScroll: true })
  emit('send')
}

function shortcut(event: globalThis.KeyboardEvent) {
  if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.isComposing) return
  event.preventDefault()
  submit()
}
</script>
