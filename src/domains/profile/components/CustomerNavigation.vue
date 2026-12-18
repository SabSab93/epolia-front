<template>
  <nav
    aria-label="Navigation principale"
    class="customer-navigation @container border-t border-epolia-border bg-epolia-surface"
  >
    <div class="mx-auto grid max-w-md grid-cols-2 gap-epolia-xs @2xs:grid-cols-4">
      <RouterLink :to="{ name: 'home' }" class="destination">
        <BaseIcon :icon="SearchIcon" />
        Explorer
      </RouterLink>
      <button
        v-for="item in upcoming"
        :key="item.label"
        type="button"
        class="destination"
        aria-haspopup="dialog"
        aria-description="Bientôt disponible"
        @click="notice = item.label"
      >
        <BaseIcon :icon="item.icon" />
        {{ item.label }}
      </button>
      <RouterLink :to="{ name: 'customer-account' }" class="destination">
        <BaseIcon :icon="PersonIcon" />
        Compte
      </RouterLink>
    </div>
  </nav>
  <BaseModal
    :open="Boolean(notice)"
    :title="notice"
    description="Bientôt disponible"
    @update:open="notice = ''"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import BriefcaseIcon from '~icons/material-symbols/cases-outline-rounded'
import ChatIcon from '~icons/material-symbols/forum-outline-rounded'
import PersonIcon from '~icons/material-symbols/person-outline-rounded'
import SearchIcon from '~icons/material-symbols/search-rounded'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseModal from '@/shared/components/BaseModal.vue'

const notice = ref('')
const upcoming = [
  { label: 'Missions', icon: BriefcaseIcon },
  { label: 'Messages', icon: ChatIcon },
]
</script>

<style scoped>
.customer-navigation {
  padding: var(--spacing-epolia-xs) calc(var(--spacing-epolia-xs) + env(safe-area-inset-right, 0px))
    calc(var(--spacing-epolia-xs) + env(safe-area-inset-bottom, 0px))
    calc(var(--spacing-epolia-xs) + env(safe-area-inset-left, 0px));
}

.destination {
  display: flex;
  min-height: 3.5rem;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-epolia-2xs);
  color: var(--color-epolia-text-secondary);
  font-size: 0.75rem;
  font-weight: 500;
  text-align: center;
  overflow-wrap: anywhere;
}

.destination svg {
  box-sizing: content-box;
  padding: var(--spacing-epolia-2xs) var(--spacing-epolia-sm);
  border-radius: 2rem;
}

.destination[aria-current='page'] {
  color: var(--color-epolia-primary);
  font-weight: 700;
}

.destination[aria-current='page'] svg,
.destination:active svg {
  background: var(--color-epolia-secondary-active);
}

.destination:focus-visible {
  outline: 2px solid var(--color-epolia-focus);
  outline-offset: 2px;
}
</style>
