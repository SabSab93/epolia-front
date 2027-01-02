<template>
  <main
    ref="content"
    tabindex="-1"
    class="epolia-screen-padding mx-auto flex h-dvh max-w-2xl flex-col overflow-hidden bg-epolia-page text-epolia-text outline-none [--epolia-screen-block:var(--spacing-epolia-sm)]"
  >
    <header class="flex items-center gap-epolia-xs border-b border-epolia-border pb-epolia-xs">
      <BaseButton
        :label="backLabel"
        variant="tertiary"
        class="size-12 shrink-0 p-0 [&>span]:sr-only"
        @click="goBack(backTo)"
      >
        <template #icon-left><BaseIcon :icon="BackIcon" /></template>
      </BaseButton>
      <ConversationIdentity
        :first-name="thread?.conversation.counterpart.firstName ?? null"
        heading
      />
    </header>
    <BaseLoader v-if="loading" show-label label="Chargement de la conversation…" />
    <div v-else-if="error" class="grid gap-epolia-sm pt-epolia-md">
      <BaseAlert :message="error" variant="error" announcement="assertive" />
      <BaseButton v-if="retryable" label="Réessayer" class="justify-self-start" @click="retry" />
    </div>
    <template v-else-if="thread">
      <MessageHistory
        :messages="messages"
        :earlier="!!thread.nextCursor"
        :loading="busy === 'history'"
        :disabled="!!busy"
        :failure="historyError"
        :read-at="readAt"
        @previous="loadEarlier"
        @withdraw="withdraw"
        @expired="expired"
      />
      <div class="relative max-h-[48dvh] shrink-0 overflow-y-auto p-1">
        <p role="status" class="sr-only">{{ announcement }}</p>
        <p
          v-for="feedback in [withdrawalError, sendError].filter(Boolean)"
          :key="feedback"
          role="alert"
          class="mb-epolia-xs text-epolia-body-small text-epolia-error"
        >
          {{ feedback }}
        </p>
        <BaseAlert v-if="notice" :message="notice" variant="warning" />
        <MessageComposer
          v-else
          v-model="draft"
          :sending="busy === 'send'"
          :disabled="!!busy"
          @send="send"
        />
      </div>
    </template>
  </main>
</template>

<script setup lang="ts">
import { watch } from 'vue'
import type { IInboxConversationDto } from '@/domains/messaging/models/dtos/inboxConversation.dto'
import type { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import BackIcon from '~icons/material-symbols/arrow-back-rounded'
import MessageComposer from '@/domains/messaging/components/MessageComposer.vue'
import MessageHistory from '@/domains/messaging/components/MessageHistory.vue'
import ConversationIdentity from '@/domains/messaging/components/ConversationIdentity.vue'
import { useConversationThread } from '@/domains/messaging/composables/useConversationThread'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'

const emit = defineEmits<{ resolved: [conversation: IInboxConversationDto | null] }>()
const props = defineProps<{ conversationId: string; role: AccountRoleEnum }>()
const {
  backTo,
  backLabel,
  thread,
  notice,
  loading,
  error,
  retryable,
  retry,
  messages,
  readAt,
  goBack,
  loadEarlier,
  draft,
  sendError,
  withdrawalError,
  expired,
  historyError,
  busy,
  announcement,
  send,
  withdraw,
} = useConversationThread(
  () => props.conversationId,
  props.role,
  () => emit('resolved', null),
)

watch([() => thread.value?.conversation, error], ([conversation, failure]) => {
  if (conversation || failure) emit('resolved', conversation ?? null)
})
</script>
