<template>
  <BaseLoader v-if="state === 'loading'" loading :show-label="false" />
  <div v-else-if="state === 'error'" class="grid gap-epolia-sm">
    <BaseAlert
      variant="error"
      announcement="assertive"
      message="Un problème est survenu de notre côté. Réessayez dans quelques instants."
    />
    <BaseButton label="Réessayer" variant="secondary" @click="retry" />
  </div>
  <template v-else>
    <BaseCard>
      <ul class="divide-y divide-epolia-border">
        <li
          v-for="row in rows"
          :key="row.id"
          class="flex items-center gap-epolia-xs py-epolia-sm first:pt-0 last:pb-0"
        >
          <BaseIcon :icon="icons[row.id]" :size="20" class="text-epolia-primary" />
          <div class="min-w-0 flex-1">
            <p class="font-semibold">{{ row.label }}</p>
            <p v-if="row.detail" class="text-epolia-body-small text-epolia-text-secondary">
              {{ row.detail }}
            </p>
            <BaseTag v-if="!row.complete" label="À compléter" variant="warning" />
          </div>
          <RouterLink
            replace
            :to="editDestination(row.id)"
            :aria-label="'Modifier ' + row.label"
            class="flex min-h-12 items-center rounded-epolia font-semibold text-epolia-primary focus-visible:outline-2 focus-visible:outline-epolia-primary"
          >
            Modifier
          </RouterLink>
        </li>
      </ul>
    </BaseCard>
    <BaseButton label="Terminer mon inscription" :disabled="!complete" @click="leave">
      <template #icon-left><BaseIcon :icon="SendIcon" :size="20" /></template>
    </BaseButton>
  </template>
  <BaseButton label="Enregistrer et finir plus tard" variant="secondary" @click="leave" />
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import PersonIcon from '~icons/material-symbols/person'
import SchoolIcon from '~icons/material-symbols/school'
import DocumentIcon from '~icons/material-symbols/description'
import ToolsIcon from '~icons/material-symbols/construction'
import EuroIcon from '~icons/material-symbols/euro-symbol'
import SendIcon from '~icons/material-symbols/send'
import { useStudentSummary } from '@/domains/onboarding/composables/useStudentSummary'
import type { IStudentSummaryRow } from '@/domains/onboarding/models/types/studentSummary.type'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseCard from '@/shared/components/BaseCard.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTag from '@/shared/components/BaseTag.vue'

const icons = {
  identity: PersonIcon,
  studies: SchoolIcon,
  verification: DocumentIcon,
  services: ToolsIcon,
  pricing: EuroIcon,
}
const emit = defineEmits<{ summaryLoaded: [rows: IStudentSummaryRow[]]; retry: [] }>()
const { rows, state, complete, load, editDestination, leave } = useStudentSummary((rows) =>
  emit('summaryLoaded', rows),
)
function retry() {
  emit('retry')
  void load()
}
</script>
