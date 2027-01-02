<template>
  <BaseToggleChoice
    v-if="auth.hasBothProfiles"
    :label="label"
    :options="profileOptions"
    :model-value="auth.activeProfile"
    size="xs"
    class="w-38 max-w-full"
    @update:model-value="$event !== auth.activeProfile && $router.push(to)"
  />
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useAuthStore } from '@/domains/auth/stores/authStore'
import BaseToggleChoice from '@/shared/components/BaseToggleChoice.vue'

withDefaults(defineProps<{ to: RouteLocationRaw; label?: string }>(), {
  label: 'Profil actif, changer de profil ouvre son espace',
})
const auth = useAuthStore()
const profileOptions = [
  { label: 'Étudiant', value: AccountRoleEnum.Student },
  { label: 'Particulier', value: AccountRoleEnum.Customer },
] as const
</script>
