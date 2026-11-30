<template>
  <BaseIcon :icon="iconForServiceDomain(domainId)" :size="20" />
</template>

<script setup lang="ts">
import { iconForServiceDomain } from '@/domains/services/components/serviceDomainIcons'
import BaseIcon from '@/shared/components/BaseIcon.vue'

defineProps<{
  domainId: string
  // Consume the label from existing callers so BaseIcon stays decorative.
  label?: string
}>()
</script>
