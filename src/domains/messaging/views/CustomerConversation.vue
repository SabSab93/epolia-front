<template>
  <AuthLayout
    :title="title"
    :back-to="returnProfile ?? { name: 'home' }"
    :back-label="returnProfile ? 'Retour à la fiche' : 'Liste des étudiants'"
    wide
  >
    <div class="grid min-w-0 gap-epolia-md">
      <BaseLoader v-if="loading" show-label label="Chargement de la conversation…" />
      <template v-else-if="error">
        <BaseAlert :message="error" variant="error" announcement="assertive" />
        <BaseButton v-if="retryable" label="Réessayer" class="justify-self-start" @click="retry" />
      </template>
      <template v-else-if="thread">
        <BaseAlert v-if="notice" :message="notice" variant="warning" />
        <p
          v-if="!thread.messages.length"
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
          <ol aria-label="Messages" class="flex min-w-0 flex-col gap-epolia-sm">
            <li
              v-for="message in thread.messages"
              :key="message.id"
              class="grid max-w-[85%] gap-epolia-2xs [overflow-wrap:anywhere]"
              :class="message.mine ? 'self-end' : 'self-start'"
            >
              <p
                class="rounded-epolia px-epolia-md py-epolia-sm whitespace-pre-wrap"
                :class="[
                  message.mine
                    ? 'bg-epolia-primary text-epolia-primary-text'
                    : 'bg-epolia-secondary-hover text-epolia-text',
                  !message.content && 'italic',
                ]"
              >
                {{ message.content ?? 'Message retiré' }}
              </p>
              <p
                class="text-epolia-body-small text-epolia-text-secondary"
                :class="{ 'text-right': message.mine }"
              >
                {{ message.mine ? 'Vous' : (recipient ?? 'Interlocuteur') }} ·
                <time :datetime="message.createdAt">{{
                  date.format(new Date(message.createdAt))
                }}</time>
              </p>
            </li>
          </ol>
        </template>
        <p v-if="!notice" class="text-center text-epolia-body-small text-epolia-text-secondary">
          L’envoi de messages n’est pas encore disponible.
        </p>
      </template>
    </div>
  </AuthLayout>
</template>

<script setup lang="ts">
import AuthLayout from '@/domains/auth/components/AuthLayout.vue'
import { useCustomerConversation } from '@/domains/messaging/composables/useCustomerConversation'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'

const props = defineProps<{ conversationId: string }>()
const { title, recipient, returnProfile, thread, notice, loading, error, retryable, retry, date } =
  useCustomerConversation(() => props.conversationId)
</script>
