<template>
  <main
    ref="content"
    tabindex="-1"
    class="epolia-screen-padding min-h-dvh bg-epolia-page text-epolia-text outline-none [--epolia-screen-block:var(--spacing-epolia-sm)]"
  >
    <div class="mx-auto grid max-w-2xl grid-cols-1 gap-epolia-md">
      <header
        class="grid grid-cols-[3rem_minmax(0,1fr)_3rem] items-center gap-epolia-xs border-b border-epolia-border pb-epolia-xs"
      >
        <BaseButton
          :label="backLabel"
          variant="tertiary"
          class="size-12 p-0 [&>span]:sr-only"
          @click="goBack(backTo)"
        >
          <template #icon-left><BaseIcon :icon="BackIcon" /></template>
        </BaseButton>
        <ConversationIdentity
          :first-name="thread?.conversation.counterpart.firstName ?? null"
          heading
        />
        <BaseButton
          v-if="messages.length"
          label="Dates et heures"
          :aria-pressed="showTimes"
          :title="showTimes ? 'Masquer les dates et heures' : 'Afficher les dates et heures'"
          variant="tertiary"
          class="size-12 p-0 aria-pressed:bg-epolia-secondary-hover [&>span]:sr-only"
          @click="showTimes = !showTimes"
        >
          <template #icon-left><BaseIcon :icon="ClockIcon" /></template>
        </BaseButton>
      </header>
      <BaseLoader v-if="loading" show-label label="Chargement de la conversation…" />
      <template v-else-if="error">
        <BaseAlert :message="error" variant="error" announcement="assertive" />
        <BaseButton v-if="retryable" label="Réessayer" class="justify-self-start" @click="retry" />
      </template>
      <template v-else-if="thread">
        <BaseAlert v-if="notice" :message="notice" variant="warning" />
        <p
          v-if="!messages.length"
          role="status"
          class="py-epolia-xl text-center text-epolia-text-secondary"
        >
          Aucun message pour le moment.
        </p>
        <template v-else>
          <p
            v-if="thread.hasEarlier"
            class="text-center text-epolia-body-small text-epolia-text-secondary"
          >
            Seuls les derniers messages sont affichés.
          </p>
          <ol
            aria-label="Messages"
            class="grid min-w-0 grid-cols-1 gap-epolia-xs"
            @touchstart.passive="startSwipe"
            @touchend.passive="endSwipe"
          >
            <li
              v-for="message in messages"
              :key="message.id"
              class="grid grid-cols-1 gap-epolia-xs"
            >
              <p
                v-if="showTimes && message.newDay"
                aria-hidden="true"
                class="py-epolia-xs text-center text-epolia-body-small text-epolia-text-secondary"
              >
                {{ message.date }}
              </p>
              <div class="flex items-center gap-epolia-xs">
                <time
                  :datetime="message.createdAt"
                  class="shrink-0 text-epolia-body-small text-epolia-text-secondary tabular-nums"
                  :class="{ 'sr-only': !showTimes }"
                >
                  <span class="sr-only"
                    >{{ message.mine ? 'Message envoyé' : 'Message reçu' }} le
                    {{ message.date }} à </span
                  >{{ message.time }}
                </time>
                <p
                  class="min-w-0 max-w-[85%] rounded-2xl px-epolia-md py-epolia-sm whitespace-pre-wrap wrap-anywhere"
                  :class="[
                    message.mine
                      ? 'ml-auto rounded-br-sm bg-epolia-primary text-epolia-primary-text'
                      : 'rounded-bl-sm bg-epolia-secondary-hover text-epolia-text',
                    !message.content && 'italic',
                  ]"
                >
                  {{ message.content ?? 'Message retiré' }}
                </p>
              </div>
            </li>
          </ol>
          <p
            v-if="readAt"
            class="-mt-epolia-xs text-right text-epolia-body-small text-epolia-text-secondary"
          >
            {{ readAt }}
          </p>
        </template>
        <p v-if="!notice" class="text-center text-epolia-body-small text-epolia-text-secondary">
          L’envoi de messages n’est pas encore disponible.
        </p>
      </template>
    </div>
  </main>
</template>

<script setup lang="ts">
import { watch } from 'vue'
import type { IInboxConversationDto } from '@/domains/messaging/models/dtos/inboxConversation.dto'
import type { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import BackIcon from '~icons/material-symbols/arrow-back-rounded'
import ClockIcon from '~icons/material-symbols/schedule-rounded'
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
  showTimes,
  startSwipe,
  endSwipe,
  goBack,
} = useConversationThread(() => props.conversationId, props.role)
watch([thread, error], ([result, failure]) => {
  if (result || failure) emit('resolved', result?.conversation ?? null)
})
</script>
