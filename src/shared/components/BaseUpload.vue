<template>
  <div class="flex min-w-0 flex-col items-start gap-epolia-xs">
    <BaseButton
      :label="label"
      variant="secondary"
      :disabled="disabled"
      :aria-describedby="error ? errorId : describedBy"
      @click="openPicker"
    >
      <template v-if="$slots.icon" #icon-left><slot name="icon" /></template>
    </BaseButton>
    <input
      ref="fileInput"
      type="file"
      :accept="accept"
      :capture="capture"
      :disabled="disabled"
      hidden
      @change="selectFile"
    />
    <p
      :id="errorId"
      role="alert"
      :class="error ? 'text-epolia-body-small text-epolia-error' : 'sr-only'"
    >
      {{ error }}
    </p>
  </div>
</template>

<script setup lang="ts">
import BaseButton from '@/shared/components/BaseButton.vue'
import { useBaseUpload } from '@/shared/composables/useBaseUpload'

const props = defineProps<{
  label: string
  formats: readonly { mimeType: string; label: string }[]
  maxSizeBytes: number
  capture?: 'user' | 'environment'
  describedBy?: string
  disabled?: boolean
}>()
const emit = defineEmits<{ select: [file: globalThis.File]; invalid: [] }>()
const { accept, error, errorId, openPicker, selectFile } = useBaseUpload(
  props,
  (file) => emit('select', file),
  () => emit('invalid'),
)
</script>
