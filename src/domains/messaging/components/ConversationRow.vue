<template>
  <ConversationIdentity :first-name="firstName" :fallback="fallback" :photo-src="photoSrc">
    <template #trailing>
      <span
        class="ml-auto flex items-center gap-epolia-2xs text-epolia-body-small text-epolia-text-secondary"
      >
        <time :datetime="updatedAt">
          <span class="sr-only">Dernière activité le {{ activity.full }}</span>
          <span aria-hidden="true">{{ activity.short }}</span>
        </time>
        <BaseIcon :icon="ChevronIcon" :size="20" class="text-epolia-placeholder" />
      </span>
    </template>
    <div
      v-if="firstName && preview"
      class="flex min-w-0 items-start gap-epolia-2xs text-epolia-body-small text-epolia-text-secondary"
    >
      <span v-if="preview.withdrawn" class="italic">Message retiré</span>
      <template v-else>
        <BaseIcon
          v-if="preview.mine"
          :icon="CheckIcon"
          :size="20"
          label="Envoyé"
          class="text-epolia-primary"
        />
        <bdi class="line-clamp-2 min-w-0 wrap-anywhere">{{ preview.text }}</bdi>
      </template>
    </div>
  </ConversationIdentity>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import CheckIcon from '~icons/material-symbols/check-rounded'
import ChevronIcon from '~icons/material-symbols/chevron-right-rounded'
import ConversationIdentity from '@/domains/messaging/components/ConversationIdentity.vue'
import { inboxDate } from '@/domains/messaging/lib/inboxDate'
import type { IInboxConversationDto } from '@/domains/messaging/models/dtos/inboxConversation.dto'
import BaseIcon from '@/shared/components/BaseIcon.vue'

const props = defineProps<{
  firstName: string | null
  fallback?: string
  photoSrc?: string
  updatedAt: string
  preview?: IInboxConversationDto['preview']
}>()
const activity = computed(() => inboxDate(props.updatedAt))
</script>
