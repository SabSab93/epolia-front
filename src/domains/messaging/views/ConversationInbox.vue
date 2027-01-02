<template>
  <RouterView v-if="active && threadId" :key="role" :role="role" @resolved="reconcileThread" />
  <div
    v-else-if="active"
    class="epolia-browse-layout overflow-hidden bg-epolia-page text-epolia-text"
  >
    <main class="epolia-screen-padding overscroll-y-contain">
      <div class="mx-auto grid max-w-md grid-cols-1 gap-epolia-lg">
        <header
          ref="heading"
          tabindex="-1"
          class="flex flex-wrap items-center justify-between gap-epolia-xs outline-none"
        >
          <BaseTitle level="h1">Messages</BaseTitle>
          <ProfileSwitch
            label="Afficher les messages du profil"
            :to="{ name: student ? 'customer-messages' : 'student-messages' }"
          />
        </header>
        <ul v-if="items.length" ref="list" aria-label="Conversations" class="bg-epolia-surface">
          <li
            v-for="item in items"
            :key="item.id"
            class="after:ml-[3.75rem] after:block after:border-b after:border-epolia-border last:after:hidden"
          >
            <RouterLink
              :to="{
                name: student ? 'student-conversation' : 'customer-conversation',
                params: { conversationId: item.id },
              }"
              class="flex min-h-12 items-center py-epolia-md hover:bg-epolia-secondary-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-epolia-focus active:bg-epolia-secondary-active"
            >
              <ConversationRow
                :first-name="item.counterpart.firstName"
                :fallback="anonymousLabels[item.status]"
                :updated-at="item.updatedAt"
                :preview="item.preview"
              />
            </RouterLink>
          </li>
        </ul>
        <BaseLoader
          v-if="loading"
          label="Chargement des conversations…"
          class="justify-self-center"
        />
        <div v-else-if="failed" class="grid gap-epolia-sm">
          <div ref="feedback" tabindex="-1">
            <BaseAlert
              message="Impossible de charger les conversations. Réessayez."
              variant="error"
              announcement="assertive"
            />
          </div>
          <BaseButton label="Réessayer" variant="secondary" @click="load" />
        </div>
        <p
          v-else-if="!items.length"
          role="status"
          class="py-epolia-xl text-center text-epolia-text-secondary"
        >
          Aucune conversation pour le moment.
        </p>
        <BaseButton
          v-else-if="nextCursor"
          variant="secondary"
          label="Voir plus de conversations"
          @click="load"
        />
      </div>
    </main>
    <StudentNavigation v-if="student" />
    <CustomerNavigation v-else />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { useConversationInbox } from '@/domains/messaging/composables/useConversationInbox'
import ConversationRow from '@/domains/messaging/components/ConversationRow.vue'
import ProfileSwitch from '@/domains/profile/components/ProfileSwitch.vue'
import CustomerNavigation from '@/domains/profile/components/CustomerNavigation.vue'
import StudentNavigation from '@/domains/profile/components/StudentNavigation.vue'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const anonymousLabels = {
  OPEN: 'Conversation',
  ACCOUNT_SUSPENDED: 'Compte indisponible',
  EXCHANGES_SUSPENDED: 'Échanges indisponibles',
  UNAVAILABLE: 'Compte indisponible',
}
const props = defineProps<{ role: AccountRoleEnum }>()
const student = computed(() => props.role === AccountRoleEnum.Student)
const { active, threadId, items, nextCursor, loading, failed, load, reconcileThread } =
  useConversationInbox(() => props.role)
</script>
