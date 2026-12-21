<template>
  <header class="mx-auto grid min-h-16 w-full max-w-md grid-cols-[1fr_auto_1fr] items-center">
    <BaseButton
      :label="backLabel"
      :disabled="disabled"
      variant="tertiary"
      class="size-12 p-0 [&>span]:sr-only"
      @click="$emit('back')"
    >
      <template #icon-left><BaseIcon :icon="IconBack" /></template>
    </BaseButton>
    <p class="text-epolia-body font-semibold">Votre profil</p>
  </header>
</template>

<script setup lang="ts">
import IconBack from '~icons/material-symbols/chevron-left'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'

defineProps<{ backLabel: string; disabled?: boolean }>()
defineEmits<{ back: [] }>()
</script>
