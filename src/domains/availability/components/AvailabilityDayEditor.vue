<template>
  <section class="flex flex-col gap-epolia-md" :aria-labelledby="titleId">
    <BaseTitle :id="titleId" level="h2" class="first-letter:uppercase">{{ title }}</BaseTitle>

    <p v-if="!rows.length" class="text-epolia-text-secondary">Aucun créneau ce jour-là.</p>

    <ul v-if="past && rows.length" class="flex flex-col gap-epolia-xs">
      <li v-for="row in rows" :key="row.key">De {{ row.start }} à {{ row.end }}</li>
    </ul>

    <p v-if="!past" class="text-epolia-body-small text-epolia-text-secondary">
      Chaque créneau s’enregistre tout seul dès que l’heure de début et l’heure de fin sont
      remplies.
    </p>

    <div v-if="!past" class="flex flex-col gap-epolia-md">
      <!-- A row is saved when the focus leaves it, not at every typed digit. -->
      <fieldset
        v-for="(row, index) in rows"
        :key="row.key"
        class="flex min-w-0 flex-col gap-epolia-xs"
        @focusout="leaveRow(row, $event)"
      >
        <legend class="sr-only">Créneau {{ index + 1 }}</legend>
        <!-- On a narrow screen the actions go under the fields, aligned right,
             so the times stay readable. -->
        <div class="flex flex-wrap items-end justify-end gap-epolia-xs">
          <div class="slot-times">
            <div class="min-w-0 flex-1">
              <BaseInput
                v-model="row.start"
                type="time"
                label="De"
                :clearable="false"
                @update:model-value="edited(row)"
              />
            </div>
            <div class="min-w-0 flex-1">
              <BaseInput
                v-model="row.end"
                type="time"
                label="À"
                :clearable="false"
                @update:model-value="edited(row)"
              />
            </div>
          </div>
          <div class="flex items-center">
            <!-- The status keeps its place so the fields never move. -->
            <span class="slot-status" :class="`slot-status-${row.status}`">
              <BaseLoader
                v-if="row.status === 'saving'"
                decorative
                inherit-color
                :show-label="false"
              />
              <BaseIcon v-else-if="row.status === 'saved'" :icon="IconSaved" label="Enregistré" />
              <BaseIcon
                v-else-if="row.status === 'error'"
                :icon="IconError"
                label="Pas enregistré"
              />
            </span>
            <button
              v-if="row.id && !changed(row) && row.status !== 'saving'"
              type="button"
              class="slot-action slot-action-copy"
              :aria-label="`Copier le créneau ${index + 1} vers un autre jour`"
              @click="openCopy(row)"
            >
              <BaseIcon :icon="IconCopy" />
            </button>
            <!-- Keeps the fields of every row aligned. -->
            <span v-else class="slot-action" aria-hidden="true" />
            <button
              type="button"
              class="slot-action"
              :aria-label="`Supprimer le créneau ${index + 1}`"
              :disabled="row.status === 'saving'"
              @click="askRemoval(row)"
            >
              <BaseIcon :icon="IconDelete" />
            </button>
          </div>
        </div>
        <p
          v-if="row.error"
          ref="saveErrors"
          role="alert"
          tabindex="-1"
          class="text-epolia-body-small text-epolia-error"
        >
          {{ row.error }}
        </p>
        <BaseButton
          v-if="row.status === 'error'"
          class="self-start"
          variant="tertiary"
          label="Réessayer"
          @click="startSave(row)"
        />
      </fieldset>

      <BaseButton variant="secondary" label="Ajouter un créneau" @click="addRow">
        <template #icon-left><BaseIcon :icon="IconAdd" :size="20" /></template>
      </BaseButton>
      <p v-if="message" class="text-epolia-body-small text-epolia-text-secondary">
        {{ message }}
      </p>
      <p role="status" class="sr-only">{{ announcement }}</p>
    </div>

    <BaseModal
      :open="Boolean(removal)"
      title="Supprimer ce créneau ?"
      :description="removal ? `${title}, de ${removal.savedStart} à ${removal.savedEnd}.` : ''"
      confirmation
      @update:open="!$event && (removal = undefined)"
    >
      <BaseAlert :message="removalError" variant="error" announcement="assertive" />
      <template #actions>
        <BaseButton variant="danger" label="Supprimer" :loading="removing" @click="remove" />
      </template>
    </BaseModal>

    <BaseModal
      :open="Boolean(copySource)"
      title="Copier ce créneau"
      :description="
        copySource ? `De ${copySource.start} à ${copySource.end}. Choisissez le jour.` : ''
      "
      cancel-label="Annuler"
      @update:open="!$event && (copySource = undefined)"
    >
      <BaseInput
        v-model="copyDay"
        type="date"
        label="Jour de la copie"
        :clearable="false"
        :error="copyError"
        :disabled="copying"
        @update:model-value="copyError = ''"
      />
      <template #actions>
        <BaseButton label="Copier" :loading="copying" @click="copy" />
      </template>
    </BaseModal>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import IconAdd from '~icons/material-symbols/add'
import IconSaved from '~icons/material-symbols/check-circle-outline'
import IconCopy from '~icons/material-symbols/content-copy-outline'
import IconDelete from '~icons/material-symbols/delete-outline'
import IconError from '~icons/material-symbols/error-outline'
import {
  createAvailability,
  deleteAvailability,
  updateAvailability,
} from '@/domains/availability/api/studentAvailabilitiesApi'
import { dayKey, dayLabel, slotTimes, timeOf } from '@/domains/availability/availabilityDates'
import type { ISlotRow } from '@/domains/availability/models/slotRow'
import type {
  IAvailabilityTimes,
  IStudentAvailabilityDto,
} from '@/domains/availability/models/dtos/studentAvailability.dto'
import { ApiError } from '@/shared/api/apiClient'
import BaseAlert from '@/shared/components/BaseAlert.vue'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseIcon from '@/shared/components/BaseIcon.vue'
import BaseInput from '@/shared/components/BaseInput.vue'
import BaseLoader from '@/shared/components/BaseLoader.vue'
import BaseModal from '@/shared/components/BaseModal.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const emit = defineEmits<{ discard: [row: ISlotRow] }>()

// The callbacks are props, not emits: a save started by leaving a field can
// end after the student opened another day, and Vue drops the emits of an
// editor that is no longer on screen.
const props = defineProps<{
  day: Date
  today: Date
  /** The saved slots that start on `day`, in order. Read when the editor opens. */
  slots: readonly IStudentAvailabilityDto[]
  drafts: readonly ISlotRow[]
  onSaved: (slot: IStudentAvailabilityDto) => void
  onRemoved: (id: string) => void
  /** Lets the calendar wait for the saves in progress before loading a week. */
  trackSave: (row: ISlotRow, save: Promise<void>) => void
}>()

const titleId = useId()
const title = computed(() => dayLabel(props.day))
const past = dayKey(props.day) < dayKey(props.today)

function savedRow(slot: IStudentAvailabilityDto): ISlotRow {
  const start = timeOf(new Date(slot.startsAt))
  const end = timeOf(new Date(slot.endsAt))
  return {
    key: Symbol(),
    day: props.day,
    id: slot.id,
    start,
    end,
    savedStart: start,
    savedEnd: end,
    status: 'idle',
    error: '',
  }
}

// A pending or rejected edit replaces its saved version, never a second row.
const rows = ref<ISlotRow[]>([
  ...props.slots.filter((slot) => !props.drafts.some((row) => row.id === slot.id)).map(savedRow),
  ...props.drafts,
])
const saveErrors = useTemplateRef<globalThis.HTMLElement[]>('saveErrors')

function focusSaveError() {
  if (!rows.value.some((row) => row.status === 'error')) return false
  saveErrors.value?.[0]?.focus()
  return true
}

defineExpose({ focusSaveError })

const message = ref('')
const announcement = ref('')
// Only the delete and copy dialogs are cancelled when the day closes: a save
// started by leaving a field must still reach the API.
const request = new globalThis.AbortController()

function changed(row: ISlotRow) {
  return row.start !== row.savedStart || row.end !== row.savedEnd
}

// An edit makes the last status and messages out of date.
function edited(row: ISlotRow) {
  if (row.status === 'error') emit('discard', row)
  if (row.status !== 'saving') row.status = 'idle'
  row.error = ''
  message.value = ''
}

function addRow() {
  message.value = ''
  rows.value.push({
    key: Symbol(),
    day: props.day,
    start: '',
    end: '',
    savedStart: '',
    savedEnd: '',
    status: 'idle',
    error: '',
  })
}

function leaveRow(row: ISlotRow, event: globalThis.FocusEvent) {
  const fieldset = event.currentTarget as globalThis.HTMLElement
  // Moving from De to À stays in the row: nothing to save yet.
  if (event.relatedTarget instanceof globalThis.Node && fieldset.contains(event.relatedTarget)) {
    return
  }
  if (row.status === 'idle' && row.start && row.end && changed(row)) startSave(row)
}

function startSave(row: ISlotRow) {
  props.trackSave(row, saveRow(row))
}

// Names the slot it overlaps when it is on screen.
function overlapMessage(row: ISlotRow, times: IAvailabilityTimes) {
  const other = rows.value.find((candidate) => {
    if (candidate === row || !candidate.id) return false
    const saved = slotTimes(props.day, candidate.savedStart, candidate.savedEnd, new Date(0))
    return !('error' in saved) && saved.startsAt < times.endsAt && saved.endsAt > times.startsAt
  })
  return other
    ? `Pas enregistré : ce créneau chevauche celui de ${other.savedStart} à ${other.savedEnd}.`
    : 'Pas enregistré : ce créneau chevauche un autre de vos créneaux.'
}

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'AVAILABILITY_LIMIT_REACHED') {
      return 'Pas enregistré : vous avez atteint le nombre maximum de créneaux à venir. Supprimez-en avant d’en ajouter.'
    }
    if (error.status === 403) {
      return 'Pas enregistré : votre compte ne permet pas de gérer des disponibilités.'
    }
  }
  return 'Pas enregistré : vérifiez votre connexion.'
}

function isNotFound(error: unknown) {
  return error instanceof ApiError && error.code === 'AVAILABILITY_NOT_FOUND'
}

async function saveRow(row: ISlotRow) {
  if (row.status === 'saving') return
  const times = slotTimes(props.day, row.start, row.end, new Date())
  if ('error' in times) {
    row.status = 'error'
    row.error = `Pas enregistré : ${times.error.charAt(0).toLowerCase()}${times.error.slice(1)}`
    return
  }
  row.status = 'saving'
  row.error = ''
  try {
    const slot = row.id ? await updateAvailability(row.id, times) : await createAvailability(times)
    const { id, savedStart, savedEnd } = savedRow(slot)
    Object.assign(row, { id, savedStart, savedEnd })
    props.onSaved(slot)
    row.status = 'saved'
    announcement.value = `Créneau de ${savedStart} à ${savedEnd} enregistré.`
    // The student changed the times during the request: save them too.
    if (changed(row) && row.start && row.end) await saveRow(row)
  } catch (error) {
    if (row.id && isNotFound(error)) {
      // Deleted on another device: the next save creates it again.
      props.onRemoved(row.id)
      Object.assign(row, { id: undefined, savedStart: '', savedEnd: '', status: 'idle' })
      return saveRow(row)
    }
    row.status = 'error'
    row.error =
      error instanceof ApiError && error.code === 'AVAILABILITY_OVERLAP'
        ? overlapMessage(row, times)
        : errorMessage(error)
  }
}

// A new row is only on screen: it goes without asking.
const removal = ref<ISlotRow>()
const removing = ref(false)
const removalError = ref('')

function askRemoval(row: ISlotRow) {
  if (!row.id) {
    emit('discard', row)
    rows.value = rows.value.filter((other) => other !== row)
    return
  }
  removalError.value = ''
  removal.value = row
}

async function remove() {
  const row = removal.value
  if (!row?.id || removing.value) return
  removing.value = true
  try {
    await deleteAvailability(row.id, request.signal)
  } catch (error) {
    if (request.signal.aborted) return
    // Already deleted elsewhere: the result is the same.
    if (!isNotFound(error)) {
      removalError.value = 'Le créneau n’a pas pu être supprimé. Réessayez.'
      removing.value = false
      return
    }
  }
  props.onRemoved(row.id)
  emit('discard', row)
  rows.value = rows.value.filter((other) => other !== row)
  removal.value = undefined
  removing.value = false
}

// The copy is a new, independent slot with the same local times.
const copySource = ref<ISlotRow>()
const copyDay = ref('')
const copyError = ref('')
const copying = ref(false)

function openCopy(row: ISlotRow) {
  copyDay.value = ''
  copyError.value = ''
  copySource.value = row
}

async function copy() {
  const row = copySource.value
  if (!row || copying.value) return
  const [year, month, date] = copyDay.value.split('-').map(Number)
  if (!year || !month || !date) {
    copyError.value = 'Choisissez un jour.'
    return
  }
  const day = new Date(year, month - 1, date)
  const times = slotTimes(day, row.start, row.end, new Date())
  if ('error' in times) {
    copyError.value = times.error
    return
  }
  copying.value = true
  try {
    const slot = await createAvailability(times, request.signal)
    props.onSaved(slot)
    if (dayKey(new Date(slot.startsAt)) === dayKey(props.day)) rows.value.push(savedRow(slot))
    copySource.value = undefined
    message.value = `Créneau copié le ${dayLabel(day)}.`
  } catch (error) {
    if (request.signal.aborted) return
    copyError.value =
      error instanceof ApiError && error.code === 'AVAILABILITY_OVERLAP'
        ? 'Ce créneau chevauche un créneau déjà prévu ce jour-là.'
        : 'Le créneau n’a pas pu être copié. Vérifiez votre connexion.'
  } finally {
    copying.value = false
  }
}

onBeforeUnmount(() => request.abort())
</script>

<style scoped>
@layer components {
  .slot-action {
    display: grid;
    flex-shrink: 0;
    place-items: center;
    min-width: 3rem;
    min-height: 3rem;
    border-radius: var(--radius-epolia);
    color: var(--color-epolia-danger);
  }

  .slot-action-copy {
    color: var(--color-epolia-primary);
  }

  .slot-action:focus-visible {
    outline: 2px solid var(--color-epolia-focus);
    outline-offset: 2px;
  }

  .slot-times {
    display: flex;
    flex: 1 1 10.5rem;
    gap: var(--spacing-epolia-xs);
    min-width: 10.5rem;
  }

  .slot-status {
    display: grid;
    flex-shrink: 0;
    place-items: center;
    width: 1.5rem;
    min-height: 3rem;
  }

  .slot-status-saving,
  .slot-status-saved {
    color: var(--color-epolia-primary);
  }

  .slot-status-error {
    color: var(--color-epolia-error);
  }

  .slot-action:disabled {
    cursor: not-allowed;
    color: var(--color-epolia-text-secondary);
  }
}
</style>
