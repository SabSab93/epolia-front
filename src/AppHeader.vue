<template>
  <header v-if="links.length" class="w-full max-w-md text-end">
    <AccountMenu :links="links" :settings="settings" :student-dashboard="studentDashboard" />
  </header>
</template>

<script setup lang="ts">
import { useAppHeader } from '@/composables/useAppHeader'
import AccountMenu from '@/domains/auth/components/AccountMenu.vue'

const props = defineProps<{ settings?: boolean; studentDashboard?: boolean }>()
const { links } = useAppHeader(() => props.studentDashboard)
</script>
