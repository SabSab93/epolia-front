<template>
  <BaseAlert
    ref="notice"
    tabindex="-1"
    :message="message"
    :variant="retry ? 'warning' : 'info'"
    announcement="polite"
    :class="{ 'sr-only': !message }"
  />
  <BaseButton v-if="retry" label="Réessayer le contrôle" variant="secondary" @click="retryCheck" />
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'

defineProps<{ message: string; retry: boolean }>()
const emit = defineEmits<{ retry: [] }>()
const notice = useTemplateRef<InstanceType<typeof BaseAlert>>('notice')
function retryCheck() {
  notice.value?.$el.focus()
  emit('retry')
}
</script>
