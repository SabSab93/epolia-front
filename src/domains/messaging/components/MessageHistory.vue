<template>
  <section
    ref="history"
    aria-label="Historique de la conversation"
    tabindex="0"
    class="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 py-epolia-sm [overflow-anchor:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-epolia-focus"
    @scroll.passive="rememberPosition"
    @touchstart.passive="startSwipe"
    @touchend.passive="endSwipe"
  >
    <div v-if="earlier" class="mb-epolia-xs grid justify-items-center gap-epolia-xs">
      <p v-if="failure" role="alert" class="text-epolia-body-small text-epolia-error">
        {{ failure }}
      </p>
      <BaseButton
        label="Messages précédents"
        variant="secondary"
        :loading="loading"
        :disabled="disabled"
        @click="loadPrevious"
      />
    </div>
    <p
      v-if="!messages.length"
      role="status"
      class="py-epolia-xl text-center text-epolia-text-secondary"
    >
      Aucun message pour le moment.
    </p>
    <ol v-else aria-label="Messages" class="grid min-w-0 grid-cols-1 gap-epolia-xs">
      <li
        v-for="message in messages"
        :key="message.id"
        tabindex="-1"
        class="grid grid-cols-1 gap-epolia-2xs rounded-lg focus-visible:outline-2 focus-visible:outline-epolia-focus"
      >
        <button
          v-if="message.newDay"
          type="button"
          class="min-h-11 justify-self-center rounded-epolia px-epolia-xs text-epolia-body-small text-epolia-text-secondary hover:bg-epolia-secondary-hover focus-visible:outline-2"
          :aria-pressed="showTimes"
          title="Afficher ou masquer les heures"
          @click="showTimes = !showTimes"
        >
          {{ message.date }}<span class="sr-only"> — heures des messages</span>
        </button>
        <div class="flex items-center gap-epolia-xs" :class="message.mine && 'justify-end'">
          <BaseButton
            v-if="message.withdrawUntil && Date.parse(message.withdrawUntil) > now"
            :label="'Retirer le message du ' + message.date + ' à ' + message.time"
            title="Retirer ce message"
            :disabled="disabled"
            variant="tertiary"
            class="size-12 shrink-0 rounded-full p-0 text-epolia-text-secondary [&>span]:sr-only"
            :aria-describedby="'body-' + message.id"
            @click="chooseMessage($event, message.id)"
          >
            <template #icon-left><BaseIcon :icon="DeleteIcon" :size="20" /></template>
          </BaseButton>
          <div
            class="grid min-w-0 max-w-[85%] gap-epolia-2xs"
            :class="message.mine && 'justify-items-end'"
          >
            <time
              :datetime="message.createdAt"
              class="text-epolia-body-small text-epolia-text-secondary tabular-nums"
              :class="{ 'sr-only': !showTimes }"
            >
              <span class="sr-only"
                >{{ message.mine ? 'Message envoyé' : 'Message reçu' }} le
                {{ message.date }} à </span
              >{{ message.time }}
            </time>
            <p
              :id="'body-' + message.id"
              dir="auto"
              class="min-w-0 max-w-full rounded-2xl px-epolia-md py-epolia-sm whitespace-pre-wrap wrap-anywhere"
              :class="[
                message.mine
                  ? 'rounded-br-sm bg-epolia-primary text-epolia-primary-text'
                  : 'rounded-bl-sm bg-epolia-secondary-hover text-epolia-text',
                !message.content && 'italic',
              ]"
            >
              {{ message.content ?? 'Message retiré' }}
            </p>
          </div>
        </div>
      </li>
    </ol>
    <p v-if="readAt" class="text-right text-epolia-body-small text-epolia-text-secondary">
      {{ readAt }}
    </p>
    <BaseModal
      :open="!!selected"
      confirmation
      title="Retirer ce message ?"
      description="Vous verrez tous les deux «&nbsp;Message retiré&nbsp;». L’autre personne a pu lire ou copier le message. Epolia conserve le texte après le retrait."
      @update:open="selected = undefined"
    >
      <template #actions>
        <BaseButton label="Retirer" variant="danger" @click="confirm" />
      </template>
    </BaseModal>
  </section>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import DeleteIcon from '~icons/material-symbols/delete-outline-rounded'
import type { IMessageDto } from '@/domains/messaging/models/dtos/message.dto'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseModal from '@/shared/components/BaseModal.vue'

const props = defineProps<{
  messages: (IMessageDto & { newDay: boolean; date: string; time: string })[]
  earlier: boolean
  loading: boolean
  disabled: boolean
  failure: string
  readAt: string | undefined
}>()
const emit = defineEmits<{ previous: []; withdraw: [id: string]; expired: [] }>()
const selected = ref<string>()
const history = useTemplateRef<globalThis.HTMLElement>('history')
const now = ref(Date.now())
const showTimes = ref(false)

function loadPrevious() {
  // The button may disappear. Move focus now, never after the user resumes typing.
  history.value?.focus({ preventScroll: true })
  emit('previous')
}

function chooseMessage(event: globalThis.MouseEvent, id: string) {
  // Focus can return to this row even when the withdrawal removes its button.
  const button = event.currentTarget as globalThis.HTMLElement
  button.closest('li')?.focus({ preventScroll: true })
  selected.value = id
}

function closeIfExpired() {
  if (!selected.value) return
  const message = props.messages.find((item) => item.id === selected.value)
  if (message?.withdrawUntil && Date.parse(message.withdrawUntil) > Date.now()) return
  selected.value = undefined
  emit('expired')
}

function confirm() {
  closeIfExpired()
  if (selected.value) emit('withdraw', selected.value)
  selected.value = undefined
}

// The server supplies the deadline and still decides whether the withdrawal succeeds.
watch(
  [() => props.messages, now],
  (_, __, cleanup) => {
    const deadlines = props.messages
      .map((message) => Date.parse(message.withdrawUntil ?? ''))
      .filter((end) => end > now.value)
    if (!deadlines.length) return
    const timer = globalThis.setTimeout(
      () => {
        now.value = Date.now()
        closeIfExpired()
      },
      Math.min(2_147_483_647, Math.min(...deadlines) - Date.now()),
    )
    cleanup(() => globalThis.clearTimeout(timer))
  },
  { immediate: true },
)

function showLatest() {
  const area = history.value
  if (area) area.scrollTop = area.scrollHeight
}
let atBottom = true
let observer: globalThis.ResizeObserver | undefined
function rememberPosition() {
  const area = history.value
  if (area) atBottom = area.scrollHeight - area.scrollTop - area.clientHeight <= 2
}

onMounted(() => {
  showLatest()
  // Keep the last line visible when the keyboard opens or the draft gains a line.
  if (!history.value || !globalThis.ResizeObserver) return
  observer = new globalThis.ResizeObserver(() => {
    if (atBottom) showLatest()
  })
  observer.observe(history.value)
})
onUnmounted(() => observer?.disconnect())

watch(showTimes, async () => {
  if (!atBottom) return
  await nextTick()
  showLatest()
})

watch(
  () => props.messages,
  async (messages, previous) => {
    const area = history.value
    if (!area) return
    const height = area.scrollHeight
    const offset = area.scrollTop
    await nextTick()
    if (messages.at(-1)?.id !== previous.at(-1)?.id) {
      atBottom = true
      showLatest()
    } else if (messages.length > previous.length) {
      // Keep the first visible line in place, even when the button disappears.
      area.scrollTop = offset + area.scrollHeight - height
      rememberPosition()
    }
  },
)

let start: globalThis.Touch | undefined
function startSwipe(event: globalThis.TouchEvent) {
  start = event.touches.length === 1 ? event.touches[0] : undefined
}
function endSwipe(event: globalThis.TouchEvent) {
  const origin = start
  start = undefined
  const end = event.changedTouches[0]
  if (!origin || !end || origin.clientX < 24 || origin.identifier !== end.identifier) return
  const distance = end.clientX - origin.clientX
  if (Math.abs(distance) >= 40 && Math.abs(distance) > Math.abs(end.clientY - origin.clientY))
    showTimes.value = distance > 0
}
</script>
