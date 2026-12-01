import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BaseInput from '@/shared/components/BaseInput.vue'

enableAutoUnmount(afterEach)

describe('BaseInput', () => {
  it('associates its visible label and required marker with the native input', () => {
    const wrapper = mount(BaseInput, {
      props: { modelValue: '', label: 'Nom', required: true },
    })
    const input = wrapper.get('input')
    expect(wrapper.get('label').attributes('for')).toBe(input.attributes('id'))
    expect(wrapper.get('label span').text()).toBe('*')
    expect(wrapper.get('label span').attributes('aria-hidden')).toBe('true')
    expect(input.element.required).toBe(true)
    expect(input.element.validity.valueMissing).toBe(true)
  })

  it('emits user input and reflects external model updates', async () => {
    const wrapper = mount(BaseInput, { props: { modelValue: '', label: 'Nom' } })
    await wrapper.get('input').setValue('Sabrina')
    expect(wrapper.emitted('update:modelValue')).toEqual([['Sabrina']])
    await wrapper.setProps({ modelValue: 'Autre nom' })
    expect(wrapper.get('input').element.value).toBe('Autre nom')
  })

  it('accepts decimal amounts and keeps the previous amount after an invalid edit', async () => {
    const wrapper = mount({
      components: { BaseInput },
      data: () => ({ amount: '25' }),
      template: '<BaseInput v-model="amount" label="Montant" variant="amount" />',
    })
    const input = wrapper.get('input')
    expect(input.attributes('inputmode')).toBe('decimal')

    input.element.setSelectionRange(1, 1)
    const letter = new InputEvent('beforeinput', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertText',
      data: 'e',
    })
    expect(input.element.dispatchEvent(letter)).toBe(false)
    expect(input.element.selectionStart).toBe(1)

    await input.setValue('25,50')
    expect(wrapper.vm.amount).toBe('25,50')
    for (const invalid of ['25x50', '2e2', '+25', '-25', '25,500', '25,5.0', '25 €']) {
      await input.setValue(invalid)
      expect(input.element.value).toBe('25,50')
      expect(wrapper.vm.amount).toBe('25,50')
    }

    await input.setValue('30.25')
    expect(wrapper.vm.amount).toBe('30.25')
    await input.setValue('')
    expect(wrapper.vm.amount).toBe('')
  })

  it('forwards native email attributes, placeholder and listeners to the input', async () => {
    const onBlur = vi.fn()
    const wrapper = mount(BaseInput, {
      props: {
        modelValue: '',
        label: 'Email',
        type: 'email',
        id: 'email',
        name: 'email',
        autocomplete: 'email',
        inputmode: 'email',
      },
      attrs: { placeholder: 'nom@exemple.fr', onBlur, form: 'profile' },
    })
    const input = wrapper.get('input')
    for (const attribute of ['type', 'id', 'name', 'autocomplete', 'inputmode']) {
      expect(input.attributes(attribute)).toBe('email')
    }
    expect(input.attributes('placeholder')).toBe('nom@exemple.fr')
    expect(input.attributes('form')).toBe('profile')
    expect(wrapper.attributes('placeholder')).toBeUndefined()
    await input.setValue('adresse-invalide')
    expect(input.element.validity.typeMismatch).toBe(true)
    await input.trigger('blur')
    expect(onBlur).toHaveBeenCalledOnce()
  })

  it.each(['text', 'email', 'textarea'] as const)(
    'keeps the %s placeholder separate from the value, label and optional help',
    async (type) => {
      const wrapper = mount(BaseInput, {
        props: { modelValue: '', type, label: 'Votre saisie', placeholder: 'Un exemple' },
      })
      const field = type === 'textarea' ? wrapper.get('textarea') : wrapper.get('input')
      expect(field.attributes('placeholder')).toBe('Un exemple')
      expect(field.element.value).toBe('')
      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
      expect(wrapper.get('label').attributes('for')).toBe(field.attributes('id'))
      expect(wrapper.find('p').exists()).toBe(false)
      await wrapper.setProps({ placeholder: 'Autre exemple', help: 'Une précision utile.' })
      expect(field.attributes('placeholder')).toBe('Autre exemple')
      expect(field.element.value).toBe('')
      expect(wrapper.get('p').text()).toBe('Une précision utile.')
      expect(field.attributes('aria-describedby')).toBe(wrapper.get('p').attributes('id'))
      await wrapper.setProps({ placeholder: undefined, help: undefined })
      expect(field.attributes('placeholder')).toBeUndefined()
      expect(wrapper.find('p').exists()).toBe(false)
    },
  )

  it('keeps an empty date empty and forwards native birth date constraints', async () => {
    const wrapper = mount(BaseInput, {
      props: {
        modelValue: '',
        type: 'date',
        label: 'Date de naissance',
        id: 'birth-date',
        name: 'birthDate',
        autocomplete: 'bday',
        required: true,
        help: 'Renseignez votre naissance.',
      },
      attrs: { min: '1900-01-01', max: '2008-10-25' },
    })
    const input = wrapper.get('input')
    expect(input.element.type).toBe('date')
    expect(input.element.value).toBe('')
    expect(input.element.validity.valueMissing).toBe(true)
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(input.attributes('name')).toBe('birthDate')
    expect(input.attributes('autocomplete')).toBe('bday')
    expect(wrapper.get('label').attributes('for')).toBe('birth-date')
    expect(input.attributes('aria-describedby')).toBe('birth-date-help')
    expect(input.element.min).toBe('1900-01-01')
    expect(input.element.max).toBe('2008-10-25')
    expect(wrapper.attributes('min')).toBeUndefined()
    expect(wrapper.attributes('max')).toBeUndefined()
    await input.setValue('1899-12-31')
    expect(input.element.validity.rangeUnderflow).toBe(true)
    await input.setValue('2008-10-26')
    expect(input.element.validity.rangeOverflow).toBe(true)
    await input.setValue('2008-10-25')
    expect(input.element.validity.valid).toBe(true)
  })

  it.each(['1996-02-29', '2000-01-01', '2024-03-31', '2024-10-27'])(
    'round-trips the civil date %s unchanged and preserves it after an error',
    async (date) => {
      const wrapper = mount(BaseInput, {
        props: { modelValue: '', type: 'date', label: 'Date', id: 'date' },
      })
      const input = wrapper.get('input')
      await input.setValue(date)
      expect(wrapper.emitted('update:modelValue')).toEqual([[date]])
      await wrapper.setProps({ modelValue: date, error: 'Vérifiez cette date.' })
      expect(input.element.value).toBe(date)
      expect(input.attributes('aria-invalid')).toBe('true')
      expect(input.attributes('aria-describedby')).toBe('date-error')
      expect(wrapper.get('#date-error').text()).toContain('Vérifiez cette date.')
      await wrapper.setProps({ modelValue: '1980-12-31', error: undefined })
      expect(input.element.value).toBe('1980-12-31')
    },
  )

  it('emits a 24-hour time and lets the native input reject an invalid one', async () => {
    const wrapper = mount(BaseInput, {
      props: { modelValue: '', type: 'time', label: 'De', id: 'start', required: true },
    })
    const input = wrapper.get('input')
    expect(input.element.type).toBe('time')
    expect(input.element.validity.valueMissing).toBe(true)
    await input.setValue('14:30')
    expect(wrapper.emitted('update:modelValue')).toEqual([['14:30']])
    await input.setValue('25:00')
    expect(input.element.value).toBe('')
    expect(wrapper.emitted('update:modelValue')).toEqual([['14:30'], ['']])
  })

  it.each(['date', 'time'] as const)(
    'shows an empty %s field in the placeholder color, not like a typed value',
    async (type) => {
      const wrapper = mount(BaseInput, { props: { modelValue: '', type, label: 'Jour' } })
      expect(wrapper.get('input').classes()).toContain('text-epolia-placeholder')
      await wrapper.setProps({ modelValue: type === 'date' ? '2026-12-02' : '14:30' })
      expect(wrapper.get('input').classes()).toContain('text-epolia-text')
      expect(wrapper.get('input').classes()).not.toContain('text-epolia-placeholder')
    },
  )

  it.each(['2023-02-29', '1900-02-29', '2024-02-30', '2024-13-01', 'invalid'])(
    'lets the native date input reject %s instead of emitting an invalid date',
    async (date) => {
      const wrapper = mount(BaseInput, {
        props: { modelValue: '2000-02-29', type: 'date', label: 'Date', required: true },
      })
      const input = wrapper.get('input')
      await input.setValue(date)
      expect(input.element.value).toBe('')
      expect(input.element.validity.valueMissing).toBe(true)
      expect(wrapper.emitted('update:modelValue')).toEqual([['']])
    },
  )

  it.each([{ disabled: true }, { readonly: true }, { clearable: false }])(
    'preserves a date without an erase action when %o',
    (state) => {
      const wrapper = mount(BaseInput, {
        props: { modelValue: '2000-02-29', type: 'date', label: 'Date', ...state },
      })
      const input = wrapper.get('input')
      expect(input.element.value).toBe('2000-02-29')
      expect(input.element.disabled).toBe('disabled' in state)
      expect(input.element.readOnly).toBe('readonly' in state)
      expect(wrapper.find('button').exists()).toBe(false)
    },
  )

  it('clears a date through v-model and returns focus without submitting', async () => {
    const onSubmit = vi.fn()
    const wrapper = mount(
      {
        components: { BaseInput },
        data: () => ({ date: '2000-02-29' }),
        methods: { onSubmit },
        template:
          '<form @submit.prevent="onSubmit"><BaseInput v-model="date" type="date" label="Date de naissance" required /></form>',
      },
      { attachTo: globalThis.document.body },
    )
    await wrapper.get('button').trigger('click')
    const input = wrapper.get('input')
    expect(wrapper.vm.date).toBe('')
    expect(input.element.value).toBe('')
    expect(input.element.validity.valueMissing).toBe(true)
    expect(wrapper.find('button').exists()).toBe(false)
    expect(globalThis.document.activeElement).toBe(input.element)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('keeps external descriptions and updates help/error associations', async () => {
    const wrapper = mount(BaseInput, {
      props: { modelValue: 'texte', label: 'Nom', id: 'name', help: 'Votre nom public' },
      attrs: { 'aria-describedby': 'external-help' },
    })
    expect(wrapper.get('input').attributes('aria-describedby')).toBe('external-help name-help')
    await wrapper.setProps({ error: 'Saisissez un nom complet.' })
    expect(wrapper.get('input').attributes('aria-describedby')).toBe(
      'external-help name-help name-error',
    )
    expect(wrapper.get('input').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('#name-error').text()).toContain('Erreur : Saisissez un nom complet.')
    expect(wrapper.get('input').element.value).toBe('texte')
    await wrapper.setProps({ help: undefined, error: undefined })
    expect(wrapper.get('input').attributes('aria-describedby')).toBe('external-help')
    expect(wrapper.get('input').attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.find('p').exists()).toBe(false)
  })

  it('generates distinct identifiers for fields mounted together', () => {
    const wrapper = mount({
      components: { BaseInput },
      template:
        '<div><BaseInput model-value="" label="Nom" /><BaseInput model-value="" label="Ville" /></div>',
    })
    const inputs = wrapper.findAll('input')
    expect(inputs[0]!.attributes('id')).not.toBe(inputs[1]!.attributes('id'))
  })

  it('supports an accessible name without a visible label', () => {
    const wrapper = mount(BaseInput, {
      props: { modelValue: '', ariaLabel: 'Rechercher une prestation', required: true },
    })
    expect(wrapper.find('label').exists()).toBe(false)
    expect(wrapper.get('input').attributes('aria-label')).toBe('Rechercher une prestation')
    expect(wrapper.get('input').element.required).toBe(true)
  })

  it.each(['text', 'textarea'] as const)(
    'clears %s, returns focus and never submits the form',
    async (type) => {
      const onSubmit = vi.fn()
      const wrapper = mount(
        {
          components: { BaseInput },
          data: () => ({ value: 'Sabrina', type }),
          methods: { onSubmit },
          template:
            '<form @submit.prevent="onSubmit"><BaseInput v-model="value" :type="type" label="Nom" /></form>',
        },
        { attachTo: globalThis.document.body },
      )
      const button = wrapper.get('button')
      expect(button.attributes('type')).toBe('button')
      expect(button.attributes('aria-label')).toBe('Effacer le champ Nom')
      await button.trigger('click')
      const field = type === 'textarea' ? wrapper.get('textarea') : wrapper.get('input')
      expect(field.element.value).toBe('')
      expect(wrapper.find('button').exists()).toBe(false)
      expect(globalThis.document.activeElement).toBe(field.element)
      expect(onSubmit).not.toHaveBeenCalled()
    },
  )

  it.each([{ disabled: true }, { readonly: true }, { clearable: false }])(
    'does not expose an erase action when %o',
    (state) => {
      const wrapper = mount(BaseInput, {
        props: { modelValue: 'Conservé', label: 'Nom', ...state },
      })
      expect(wrapper.find('button').exists()).toBe(false)
      expect(wrapper.get('input').element.value).toBe('Conservé')
      expect(wrapper.get('input').element.disabled).toBe(Boolean('disabled' in state))
      expect(wrapper.get('input').element.readOnly).toBe(Boolean('readonly' in state))
    },
  )

  it('shows the erase action only for a nonempty value', async () => {
    const wrapper = mount(BaseInput, { props: { modelValue: '', label: 'Nom' } })
    expect(wrapper.find('button').exists()).toBe(false)
    await wrapper.setProps({ modelValue: 'Rempli' })
    expect(wrapper.find('button').exists()).toBe(true)
  })

  it('preserves multiline input, external updates and accessible textarea attributes', async () => {
    const wrapper = mount(BaseInput, {
      props: {
        type: 'textarea',
        modelValue: '',
        label: 'Message',
        name: 'message',
        id: 'message',
        required: true,
        help: 'Votre demande',
        error: 'Complétez le message.',
      },
      attrs: { maxlength: 500, placeholder: 'Votre message' },
    })
    const textarea = wrapper.get('textarea')
    expect(wrapper.find('input').exists()).toBe(false)
    expect(textarea.element.rows).toBe(4)
    expect(textarea.element.required).toBe(true)
    expect(textarea.element.validity.valueMissing).toBe(true)
    expect(textarea.attributes('name')).toBe('message')
    expect(textarea.attributes('maxlength')).toBe('500')
    expect(textarea.attributes('placeholder')).toBe('Votre message')
    expect(wrapper.get('label').attributes('for')).toBe('message')
    expect(textarea.attributes('aria-describedby')).toBe('message-help message-error')
    expect(textarea.attributes('aria-invalid')).toBe('true')
    await textarea.setValue('Bonjour,\nVoici ma demande.')
    expect(wrapper.emitted('update:modelValue')).toEqual([['Bonjour,\nVoici ma demande.']])
    await wrapper.setProps({ modelValue: 'Autre\nmessage', rows: 6 })
    expect(textarea.element.value).toBe('Autre\nmessage')
    expect(textarea.element.rows).toBe(6)
  })

  it.each([{ disabled: true }, { readonly: true }, { clearable: false }])(
    'keeps textarea content without an erase action when %o',
    (state) => {
      const wrapper = mount(BaseInput, {
        props: {
          type: 'textarea',
          modelValue: 'Conservé\nsur deux lignes',
          label: 'Message',
          ...state,
        },
      })
      const textarea = wrapper.get('textarea')
      expect(textarea.element.value).toBe('Conservé\nsur deux lignes')
      expect(textarea.element.disabled).toBe('disabled' in state)
      expect(textarea.element.readOnly).toBe('readonly' in state)
      expect(wrapper.find('button').exists()).toBe(false)
    },
  )

  it('describes noneditable states even without a visible label', async () => {
    const wrapper = mount(BaseInput, {
      props: { modelValue: 'Valeur conservée', ariaLabel: 'Nom', id: 'name', readonly: true },
      attrs: { 'aria-describedby': 'external-help' },
    })
    const input = wrapper.get('input')
    expect(wrapper.find('label').exists()).toBe(false)
    expect(wrapper.get('#name-state').text()).toBe('Lecture seule.')
    expect(input.attributes('aria-describedby')).toBe('external-help name-state')
    expect(input.element.readOnly).toBe(true)
    expect(wrapper.find('button').exists()).toBe(false)
    await wrapper.setProps({ disabled: true })
    expect(wrapper.get('#name-state').text()).toBe('Champ désactivé.')
    expect(input.element.disabled).toBe(true)
    expect(input.element.value).toBe('Valeur conservée')
    await wrapper.setProps({ readonly: false, disabled: false })
    expect(wrapper.find('#name-state').exists()).toBe(false)
    expect(input.attributes('aria-describedby')).toBe('external-help')
    expect(wrapper.find('button').exists()).toBe(true)
  })

  it('keeps the model and clear focus working when the native control type changes', async () => {
    const wrapper = mount(
      {
        components: { BaseInput },
        data: () => ({ value: 'Texte conservé', type: 'text' }),
        template: '<BaseInput v-model="value" :type="type" label="Message" />',
      },
      { attachTo: globalThis.document.body },
    )
    await wrapper.setData({ type: 'textarea' })
    expect(wrapper.find('input').exists()).toBe(false)
    expect(wrapper.get('textarea').element.value).toBe('Texte conservé')
    await wrapper.get('textarea').setValue('Bonjour,\nVoici ma demande.')
    expect(wrapper.vm.value).toBe('Bonjour,\nVoici ma demande.')
    await wrapper.get('button').trigger('click')
    expect(wrapper.vm.value).toBe('')
    expect(globalThis.document.activeElement).toBe(wrapper.get('textarea').element)
    await wrapper.setData({ type: 'email', value: 'demo@example.com' })
    expect(wrapper.get('input').element.type).toBe('email')
    expect(wrapper.get('input').element.value).toBe('demo@example.com')
  })

  it('refreshes external ARIA attributes without losing its internal help association', async () => {
    const wrapper = mount({
      components: { BaseInput },
      data: () => ({ description: 'initial-help', invalid: false }),
      template:
        '<BaseInput model-value="" id="name" label="Nom" help="Votre nom public" :aria-describedby="description" :aria-invalid="invalid" />',
    })
    const input = wrapper.get('input')
    expect(input.attributes('aria-describedby')).toBe('initial-help name-help')
    expect(input.attributes('aria-invalid')).toBe('false')
    await wrapper.setData({ description: 'updated-help', invalid: true })
    expect(input.attributes('aria-describedby')).toBe('updated-help name-help')
    expect(input.attributes('aria-invalid')).toBe('true')
  })

  it('counts the characters when the counter is enabled', async () => {
    const wrapper = mount(BaseInput, {
      props: {
        modelValue: 'Bonjour',
        type: 'textarea',
        id: 'bio',
        label: 'Présentation',
        help: 'Visible sur votre profil',
        maxlength: 350,
        showCharacterCount: true,
      },
    })
    const textarea = wrapper.get('textarea')
    const counter = wrapper.get('[data-testid="character-count"]')
    expect(textarea.attributes('maxlength')).toBe('350')
    expect(counter.text()).toBe('7 / 350')
    expect(counter.attributes('aria-hidden')).toBe('true')
    expect(wrapper.get('#bio-limit').text()).toBe('350 caractères maximum.')
    expect(textarea.attributes('aria-describedby')).toBe('bio-help bio-limit')
    await wrapper.setProps({ modelValue: 'Bonjour !' })
    expect(counter.text()).toBe('9 / 350')
  })

  it('only limits the field when a maximum length is given without the counter', () => {
    const wrapper = mount(BaseInput, {
      props: {
        modelValue: 'Bonjour',
        id: 'school',
        label: 'Établissement',
        help: 'Nom complet',
        maxlength: 150,
      },
    })
    const input = wrapper.get('input')
    expect(input.attributes('maxlength')).toBe('150')
    expect(input.attributes('aria-describedby')).toBe('school-help')
    expect(wrapper.find('[data-testid="character-count"]').exists()).toBe(false)
    expect(wrapper.find('#school-limit').exists()).toBe(false)
  })

  it('shows no counter without a maximum length', () => {
    const wrapper = mount(BaseInput, {
      props: {
        modelValue: 'Bonjour',
        type: 'textarea',
        id: 'bio',
        label: 'Présentation',
        showCharacterCount: true,
      },
    })
    expect(wrapper.get('textarea').attributes('maxlength')).toBeUndefined()
    expect(wrapper.find('[data-testid="character-count"]').exists()).toBe(false)
    expect(wrapper.find('#bio-limit').exists()).toBe(false)
  })
})

describe('BaseInput password', () => {
  it.each(['current-password', 'new-password'])(
    'preserves %s and disables text correction even while revealed',
    async (autocomplete) => {
      const wrapper = mount(BaseInput, {
        props: {
          modelValue: '',
          type: 'password',
          label: 'Mot de passe',
          id: 'secret',
          autocomplete,
          clearable: false,
          required: true,
        },
        attrs: { spellcheck: true, autocapitalize: 'words', autocorrect: 'on' },
      })
      const input = wrapper.get('input')
      expect(input.element.type).toBe('password')
      expect(input.element.required).toBe(true)
      const toggle = wrapper.get('button')
      expect(toggle.attributes('type')).toBe('button')
      expect(toggle.attributes('aria-controls')).toBe('secret')
      expect(toggle.attributes('aria-label')).toBe('Afficher Mot de passe')
      expect(toggle.attributes('aria-pressed')).toBeUndefined()
      await toggle.trigger('click')
      expect(input.element.type).toBe('text')
      expect(input.attributes('autocomplete')).toBe(autocomplete)
      expect(input.attributes('spellcheck')).toBe('false')
      expect(input.attributes('autocapitalize')).toBe('none')
      expect(input.attributes('autocorrect')).toBe('off')
      expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    },
  )

  it('reveals and hides the same input without changing its value, selection, focus or form submission', async () => {
    const submit = vi.fn()
    const wrapper = mount(
      {
        components: { BaseInput },
        data: () => ({ value: 'Demo-fictive-27!' }),
        methods: { submit },
        template:
          '<form @submit.prevent="submit"><BaseInput v-model="value" id="secret" type="password" label="Mot de passe" name="password" :clearable="false" /></form>',
      },
      { attachTo: document.body },
    )
    await wrapper.get('input').setValue('  Demo-fictive-27!  ')
    const input = wrapper.get('input').element
    input.setSelectionRange(2, 7, 'forward')
    const toggle = wrapper.get('button')
    ;(toggle.element as HTMLButtonElement).focus()
    await toggle.trigger('click')
    await flushPromises()
    expect(wrapper.get('input').element).toBe(input)
    expect(input.type).toBe('text')
    expect(input.selectionStart).toBe(2)
    expect(input.selectionEnd).toBe(7)
    expect(document.activeElement).toBe(toggle.element)
    expect(wrapper.vm.value).toBe('  Demo-fictive-27!  ')
    expect(new FormData(wrapper.get('form').element).get('password')).toBe(wrapper.vm.value)
    await toggle.trigger('click')
    await flushPromises()
    expect(input.type).toBe('password')
    expect(document.activeElement).toBe(toggle.element)
    expect(submit).not.toHaveBeenCalled()
  })

  it('keeps visibility independent and allows readonly consultation while blocking disabled actions', async () => {
    const wrapper = mount({
      components: { BaseInput },
      data: () => ({ disabled: true, readonly: false }),
      template:
        '<div><BaseInput model-value="Fictif A" type="password" label="Premier" :disabled="disabled" :readonly="readonly" /><BaseInput model-value="Fictif B" type="password" label="Second" :clearable="false" /></div>',
    })
    const fields = wrapper.findAllComponents(BaseInput)
    const first = fields[0]!
    expect(first.get('button').element.disabled).toBe(true)
    await first.get('button').trigger('click')
    expect(first.get('input').element.type).toBe('password')
    await wrapper.setData({ disabled: false, readonly: true })
    expect(first.get('input').element.readOnly).toBe(true)
    expect(first.findAll('button')).toHaveLength(1)
    await first.get('button').trigger('click')
    await flushPromises()
    expect(first.get('input').element.type).toBe('text')
    expect(fields[1]!.get('input').element.type).toBe('password')
    await wrapper.setData({ disabled: true })
    expect(first.get('input').element.type).toBe('password')
  })

  it('masks again on clearing or switching types without losing the controlled value', async () => {
    const wrapper = mount(
      {
        components: { BaseInput },
        data: () => ({ value: 'Demo fictive', type: 'password' }),
        template: '<BaseInput v-model="value" :type="type" label="Secret" />',
      },
      { attachTo: document.body },
    )
    const toggle = () =>
      wrapper.findAll('button').find((button) => button.attributes('aria-controls'))!
    await toggle().trigger('click')
    await flushPromises()
    await wrapper.setData({ type: 'text' })
    await wrapper.setData({ type: 'password' })
    expect(wrapper.get('input').element.type).toBe('password')
    expect(wrapper.vm.value).toBe('Demo fictive')
    await toggle().trigger('click')
    await flushPromises()
    const clear = wrapper
      .findAll('button')
      .find((button) => button.attributes('aria-label')?.startsWith('Effacer'))!
    await clear.trigger('click')
    await flushPromises()
    expect(wrapper.vm.value).toBe('')
    expect(wrapper.get('input').element.type).toBe('password')
    expect(document.activeElement).toBe(wrapper.get('input').element)
  })

  it.each(['text', 'email', 'date', 'textarea', 'password'] as const)(
    'keeps %s native reset and its cancellation consistent with v-model',
    async (type) => {
      const value = type === 'date' ? '2000-01-01' : 'Demo fictive'
      const wrapper = mount(
        {
          components: { BaseInput },
          data: () => ({ value, type }),
          template:
            '<form><BaseInput v-model="value" :type="type" label="Champ" :clearable="false" /></form>',
        },
        { attachTo: document.body },
      )
      if (type === 'password') {
        await wrapper.get('button').trigger('click')
        await flushPromises()
      }
      const form = wrapper.get('form').element
      form.addEventListener('reset', (event) => event.preventDefault(), { once: true })
      form.reset()
      await new Promise((resolve) => setTimeout(resolve, 0))
      await flushPromises()
      expect(wrapper.vm.value).toBe(value)
      if (type === 'password') expect(wrapper.get('input').element.type).toBe('text')
      form.reset()
      await new Promise((resolve) => setTimeout(resolve, 0))
      await flushPromises()
      expect(wrapper.vm.value).toBe('')
      expect(
        wrapper.get<HTMLInputElement | HTMLTextAreaElement>('input,textarea').element.value,
      ).toBe('')
      if (type === 'password') expect(wrapper.get('input').element.type).toBe('password')
    },
  )

  it('resets a password associated with a late external form and ignores unrelated forms', async () => {
    const wrapper = mount(
      {
        components: { BaseInput },
        data: () => ({ value: 'Demo fictive', show: false }),
        template:
          '<div><form id="other"></form><form v-if="show" id="late"></form><BaseInput v-model="value" type="password" label="Secret" form="late" :clearable="false" /></div>',
      },
      { attachTo: document.body },
    )
    await wrapper.get('button').trigger('click')
    await wrapper.setData({ show: true })
    wrapper.get<HTMLFormElement>('#other').element.reset()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await flushPromises()
    expect(wrapper.vm.value).toBe('Demo fictive')
    expect(wrapper.get('input').element.type).toBe('text')
    wrapper.get<HTMLFormElement>('#late').element.reset()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await flushPromises()
    expect(wrapper.vm.value).toBe('')
    expect(wrapper.get('input').element.type).toBe('password')
  })
})
