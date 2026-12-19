<template>
  <nav
    aria-label="Navigation principale"
    class="profile-navigation @container border-t border-epolia-border bg-epolia-surface"
  >
    <div
      class="mx-auto grid max-w-md gap-epolia-xs"
      :class="
        summary
          ? 'grid-cols-1 @min-[16rem]:grid-cols-2 @2xs:grid-cols-4'
          : 'grid-cols-1 @min-[16rem]:grid-cols-3'
      "
    >
      <template v-for="item in items" :key="item.label">
        <RouterLink v-if="item.route" class="destination" :to="{ name: item.route }">
          <BaseIcon :icon="item.icon" />{{ item.label }}
        </RouterLink>
        <button
          v-else
          type="button"
          class="destination"
          aria-haspopup="dialog"
          :aria-description="unavailable"
          @click="notice = item.label"
        >
          <BaseIcon :icon="item.icon" />{{ item.label }}
        </button>
      </template>
    </div>
  </nav>
  <BaseModal
    :open="Boolean(notice)"
    :title="notice"
    :description="unavailable"
    @update:open="notice = ''"
  />
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import BriefcaseIcon from '~icons/material-symbols/cases-outline-rounded'
import ChatIcon from '~icons/material-symbols/forum-outline-rounded'
import DashboardIcon from '~icons/material-symbols/explore-outline-rounded'
import WalletIcon from '~icons/material-symbols/account-balance-wallet-outline-rounded'
import PersonIcon from '~icons/material-symbols/person-outline-rounded'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseModal from '@/shared/components/BaseModal.vue'
const props = defineProps<{ summary: boolean }>()
const notice = ref('')
const unavailable = computed(() => (props.summary ? 'Bientôt disponible' : 'Indisponible'))
const missions = { label: 'Missions', icon: BriefcaseIcon, route: null }
const messages = { label: 'Messages', icon: ChatIcon, route: null }
const items = computed(() =>
  props.summary
    ? [
        missions,
        messages,
        { label: 'Revenus', icon: WalletIcon, route: null },
        { label: 'Profil', icon: PersonIcon, route: 'student-profile' },
      ]
    : [missions, { label: 'Dashboard', icon: DashboardIcon, route: 'student-dashboard' }, messages],
)
</script>
<style scoped src="./profileNavigation.css"></style>
