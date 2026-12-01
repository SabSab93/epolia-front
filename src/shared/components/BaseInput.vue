<template>
  <div class="flex min-w-0 flex-col gap-epolia-xs">
    <label
      v-if="label"
      :for="inputId"
      class="text-epolia-body font-semibold break-words text-epolia-text"
    >
      {{ label }}<span v-if="required" aria-hidden="true" class="ms-epolia-2xs">*</span>
    </label>
    <div
      class="flex min-w-0 items-start gap-epolia-xs rounded-lg border focus-within:outline-2 focus-within:-outline-offset-2"
      :class="[
        variant === 'amount' && 'relative',
        type === 'password' && 'flex-wrap',
        disabled
          ? 'bg-epolia-input-disabled'
          : readonly
            ? 'bg-epolia-input-readonly'
            : 'bg-epolia-surface',
        isInvalid
          ? 'border-epolia-error focus-within:outline-epolia-error'
          : disabled
            ? 'border-epolia-input-disabled-border'
            : 'border-epolia-primary focus-within:outline-epolia-primary',
      ]"
    >
      <textarea
        v-if="type === 'textarea'"
        v-bind="controlAttributes()"
        ref="control"
        v-model="model"
        :rows="rows"
        :class="[controlClasses, 'resize-y text-epolia-text']"
      />
      <input
        v-else-if="variant === 'amount'"
        v-bind="controlAttributes()"
        ref="control"
        :value="model"
        type="text"
        :class="[controlClasses, 'amount-control text-epolia-text']"
        @beforeinput="preventInvalidAmountEdit"
        @input="updateAmount"
      />
      <input
        v-else
        v-bind="controlAttributes()"
        ref="control"
        v-model="model"
        :type="nativeType"
        :class="[
          controlClasses,
          showsEmptyFormat ? 'text-epolia-placeholder' : 'text-epolia-text',
          type === 'password' && 'password-control',
        ]"
      />
      <span
        v-if="variant === 'amount'"
        aria-hidden="true"
        class="pointer-events-none absolute inset-y-0 end-epolia-sm grid place-items-center"
        >€</span
      >
      <button
        v-if="clearable && model && !disabled && !readonly"
        type="button"
        :aria-label="`Effacer le champ ${label || ariaLabel || attrs['aria-label'] || ''}`.trim()"
        class="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-lg text-epolia-body text-epolia-primary active:bg-epolia-secondary-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-epolia-primary"
        @click="clear"
      >
        <span aria-hidden="true" class="text-2xl leading-none">×</span>
      </button>
      <button
        v-if="type === 'password'"
        type="button"
        :aria-label="`${passwordAction} ${fieldName}`"
        :aria-controls="inputId"
        :disabled="disabled"
        class="password-toggle"
        @click="togglePassword"
      >
        <span
          aria-hidden="true"
          class="password-icon"
          :style="{ '--password-icon': passwordIcon }"
        />
      </button>
    </div>
    <p
      v-if="stateDescription"
      :id="`${inputId}-state`"
      class="text-epolia-body-small text-epolia-text-secondary"
    >
      {{ stateDescription }}
    </p>
    <div v-if="help || hasCharacterCount" class="flex flex-wrap items-start gap-x-epolia-sm">
      <p
        v-if="help"
        :id="`${inputId}-help`"
        class="min-w-0 flex-1 text-epolia-body-small break-words text-epolia-text-secondary"
      >
        {{ help }}
      </p>
      <!-- Hidden from screen readers, which would reread it on every keystroke:
           they get the fixed limit below instead. -->
      <p
        v-if="hasCharacterCount"
        data-testid="character-count"
        aria-hidden="true"
        class="ms-auto text-epolia-body-small text-epolia-text-secondary tabular-nums"
      >
        {{ model.length }} / {{ maxlength }}
      </p>
    </div>
    <p v-if="hasCharacterCount" :id="`${inputId}-limit`" class="sr-only">
      {{ maxlength }} caractères maximum.
    </p>
    <p
      v-if="error"
      :id="`${inputId}-error`"
      class="text-epolia-body-small break-words text-epolia-error"
    >
      Erreur : {{ error }}
    </p>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  ref,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
  watchPostEffect,
  type InputHTMLAttributes,
} from 'vue'
import eyeOpen from '@/shared/assets/icons/eye-open.svg'
import eyeClosed from '@/shared/assets/icons/eye-closed.svg'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    ariaLabel?: string
    variant?: 'amount'
    clearable?: boolean
    id?: string
    type?: 'text' | 'email' | 'date' | 'time' | 'textarea' | 'password'
    rows?: number
    maxlength?: number
    showCharacterCount?: boolean
    name?: string
    autocomplete?: string
    placeholder?: string
    inputmode?: InputHTMLAttributes['inputmode']
    help?: string
    error?: string
    required?: boolean
    disabled?: boolean
    readonly?: boolean
  }>(),
  {
    label: undefined,
    ariaLabel: undefined,
    variant: undefined,
    clearable: true,
    id: undefined,
    type: 'text',
    rows: 4,
    maxlength: undefined,
    showCharacterCount: false,
    name: undefined,
    autocomplete: undefined,
    placeholder: undefined,
    inputmode: undefined,
    help: undefined,
    error: undefined,
    required: false,
    disabled: false,
    readonly: false,
  },
)

const model = defineModel<string>({ required: true })
const generatedId = useId()
const inputId = computed(() => props.id ?? generatedId)
const attrs = useAttrs()
// maxlength alone only limits the input; the counter is opt-in so existing fields keep their rendering.
const hasCharacterCount = computed(() => props.showCharacterCount && props.maxlength !== undefined)
const isInvalid = computed(() => Boolean(props.error) || attrs['aria-invalid'] === true)
const stateDescription = computed(() =>
  props.disabled ? 'Champ désactivé.' : props.readonly ? 'Lecture seule.' : undefined,
)
const control = useTemplateRef('control')
const passwordVisible = ref(false)
const passwordIcon = computed(() => `url("${passwordVisible.value ? eyeOpen : eyeClosed}")`)
const nativeType = computed(() =>
  props.type === 'password' && passwordVisible.value ? 'text' : props.type,
)
const passwordAction = computed(() => (passwordVisible.value ? 'Masquer' : 'Afficher'))
const fieldName = computed(
  () => props.label || props.ariaLabel || attrs['aria-label'] || 'le mot de passe',
)
const controlClasses =
  'min-h-12 min-w-0 flex-1 rounded-lg bg-transparent px-epolia-sm py-epolia-sm text-epolia-body placeholder:text-epolia-placeholder focus:outline-none disabled:cursor-not-allowed'
// An empty date or time field shows the browser's format (jj/mm/aaaa, --:--),
// not a placeholder: it gets the placeholder color so it does not look filled.
const showsEmptyFormat = computed(
  () => (props.type === 'date' || props.type === 'time') && !model.value,
)
const amountDraft = /^[0-9]*(?:[.,][0-9]{0,2})?$/

function preventInvalidAmountEdit(event: globalThis.InputEvent) {
  if (event.data === null || !event.cancelable) return
  const input = event.currentTarget as globalThis.HTMLInputElement
  const start = input.selectionStart ?? input.value.length
  const end = input.selectionEnd ?? start
  const nextValue = input.value.slice(0, start) + event.data + input.value.slice(end)
  if (!amountDraft.test(nextValue)) event.preventDefault()
}

function updateAmount(event: globalThis.Event) {
  const input = event.currentTarget as globalThis.HTMLInputElement
  if (amountDraft.test(input.value)) {
    model.value = input.value
  } else {
    input.value = model.value
  }
}

function clear() {
  model.value = ''
  control.value?.focus()
}

async function togglePassword() {
  const element = control.value
  if (props.type !== 'password' || props.disabled || !element) return
  const { selectionStart, selectionEnd, selectionDirection } = element
  passwordVisible.value = !passwordVisible.value
  await nextTick()
  if (
    control.value === element &&
    props.type === 'password' &&
    selectionStart !== null &&
    selectionEnd !== null
  ) {
    element.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? 'none')
  }
}

watch([() => props.type, () => props.disabled], () => {
  passwordVisible.value = false
})
watch(model, (value) => {
  if (!value) passwordVisible.value = false
})
watchPostEffect((onCleanup) => {
  const element = control.value
  if (!element) return
  const reset = (event: globalThis.Event) => {
    if (event.target !== element.form) return
    globalThis.setTimeout(() => {
      if (event.defaultPrevented || control.value !== element) return
      model.value = element.value
      passwordVisible.value = false
    }, 0)
  }
  element.ownerDocument.addEventListener('reset', reset, true)
  onCleanup(() => element.ownerDocument.removeEventListener('reset', reset, true))
})

function controlAttributes() {
  return {
    ...attrs,
    ...(props.type === 'password'
      ? { spellcheck: false, autocapitalize: 'none', autocorrect: 'off' }
      : {}),
    id: inputId.value,
    name: props.name,
    maxlength: props.maxlength,
    autocomplete: props.autocomplete,
    placeholder: props.placeholder,
    inputmode: props.variant === 'amount' ? 'decimal' : props.inputmode,
    required: props.required,
    disabled: props.disabled,
    readonly: props.readonly,
    'aria-label': props.ariaLabel ?? (attrs['aria-label'] as string | undefined),
    'aria-describedby': describedBy(),
    'aria-invalid': isInvalid.value
      ? true
      : (attrs['aria-invalid'] as InputHTMLAttributes['aria-invalid']),
  }
}

function describedBy() {
  return (
    [
      attrs['aria-describedby'],
      stateDescription.value ? `${inputId.value}-state` : undefined,
      props.help ? `${inputId.value}-help` : undefined,
      hasCharacterCount.value ? `${inputId.value}-limit` : undefined,
      props.error ? `${inputId.value}-error` : undefined,
    ]
      .filter(Boolean)
      .join(' ') || undefined
  )
}
</script>

<style scoped>
.amount-control {
  padding-inline: var(--spacing-epolia-2xs) var(--spacing-epolia-lg);
  text-align: center;
}

.password-control {
  flex-basis: 8rem;
}
.password-toggle {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: 3rem;
  min-height: 3rem;
  border-radius: var(--radius);
  color: var(--color-epolia-primary);
  cursor: pointer;
  touch-action: manipulation;
}
.password-icon {
  width: 1.5rem;
  height: 1.5rem;
  background-color: currentColor;
  -webkit-mask: var(--password-icon) center / contain no-repeat;
  mask: var(--password-icon) center / contain no-repeat;
}
.password-toggle:focus-visible {
  outline: 2px solid var(--color-epolia-primary);
  outline-offset: 2px;
}
.password-toggle:active {
  background: var(--color-epolia-secondary-active);
}
.password-toggle:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
@media (forced-colors: active) {
  .password-icon {
    background-color: ButtonText;
    forced-color-adjust: none;
  }
  .password-toggle:disabled .password-icon {
    background-color: GrayText;
  }
}
</style>
