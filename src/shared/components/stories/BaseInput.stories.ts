import { computed, ref, watch } from 'vue'
import type { Meta, StoryObj } from '@storybook/vue3'
import BaseInput from '@/shared/components/BaseInput.vue'

type InputStoryArgs = InstanceType<typeof BaseInput>['$props'] & {
  showLabel: boolean
  showHelp: boolean
  showError: boolean
}

const meta = {
  title: 'Shared/BaseInput',
  component: BaseInput,
  tags: ['autodocs'],
  args: {
    modelValue: '',
    label: 'Nom',
    placeholder: 'Indiquez votre nom',
    ariaLabel: 'Nom',
    type: 'text',
    rows: 4,
    clearable: true,
    required: false,
    disabled: false,
    readonly: false,
    showLabel: true,
    showHelp: false,
    showError: false,
    help: 'Indiquez votre nom.',
    error: 'Vérifiez votre saisie.',
  },
  argTypes: {
    type: { control: 'select', options: ['text', 'email', 'date', 'time', 'textarea', 'password'] },
    showLabel: { name: 'Afficher le label', control: 'boolean' },
    showHelp: { name: 'Afficher l’aide', control: 'boolean' },
    showError: { name: 'Afficher l’erreur', control: 'boolean' },
    label: { name: 'Texte du label', control: 'text' },
    placeholder: { name: 'Placeholder', control: 'text', if: { arg: 'type', neq: 'date' } },
    help: { name: 'Texte de l’aide', control: 'text', if: { arg: 'showHelp' } },
    error: { name: 'Texte de l’erreur', control: 'text', if: { arg: 'showError' } },
    ariaLabel: { control: 'text', if: { arg: 'showLabel', truthy: false } },
    required: { control: 'boolean' },
    disabled: { control: 'boolean' },
    readonly: { control: 'boolean' },
    clearable: { control: 'boolean' },
    rows: { control: { type: 'number', min: 1 }, if: { arg: 'type', eq: 'textarea' } },
    maxlength: { name: 'Longueur maximale', control: { type: 'number', min: 1 } },
    showCharacterCount: { name: 'Afficher le compteur', control: 'boolean' },
    autocomplete: {
      control: 'select',
      options: ['current-password', 'new-password'],
      if: { arg: 'type', eq: 'password' },
    },
    inputmode: {
      control: 'select',
      options: ['text', 'email', 'search', 'tel', 'url', 'numeric', 'decimal', 'none'],
    },
  },
  decorators: [() => ({ template: '<div class="w-full max-w-md p-epolia-md"><story /></div>' })],
  render: (args) => ({
    components: { BaseInput },
    setup() {
      const value = ref(args.modelValue)
      watch(
        () => args.modelValue,
        (next) => {
          value.value = next
        },
      )
      const fieldProps = computed(() => {
        const { showLabel, showHelp, showError, ...props } = args
        return {
          ...props,
          label: showLabel ? props.label : undefined,
          ariaLabel: showLabel ? undefined : props.ariaLabel,
          help: showHelp ? props.help : undefined,
          error: showError ? props.error : undefined,
        }
      })
      return { fieldProps, value }
    },
    template: '<BaseInput v-bind="fieldProps" v-model="value" />',
  }),
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Les contrôles permettent d’afficher le label, l’aide et l’erreur et de modifier leur texte. Le placeholder donne un exemple dans le champ vide et ne remplace pas le label. L’aide sous le champ reste optionnelle. Le type date utilise les repères de format du navigateur, sans placeholder personnalisé. Sans label visible, renseigner ariaLabel. Le textarea utilise 4 lignes par défaut.',
      },
    },
  },
} satisfies Meta<InputStoryArgs>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Text: Story = { name: 'Texte' }
export const Textarea: Story = {
  name: 'Area',
  args: {
    type: 'textarea',
    label: 'Message',
    ariaLabel: 'Message',
    placeholder: 'Écrivez votre message',
    help: 'Vous pouvez écrire sur plusieurs lignes.',
    error: 'Précisez votre demande.',
  },
}
export const TextareaWithCounter: Story = {
  name: 'Area avec compteur',
  args: {
    type: 'textarea',
    label: 'Présentez-vous en quelques mots',
    ariaLabel: 'Présentez-vous en quelques mots',
    placeholder: undefined,
    modelValue:
      'Étudiante en Master Informatique, je vous aide à installer vos appareils et à prendre en main vos logiciels, avec patience et sans jargon.',
    maxlength: 350,
    showCharacterCount: true,
    help: 'Visible sur votre profil',
    showHelp: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          '`maxlength` limite la saisie ; `showCharacterCount` affiche en plus le compteur à droite de l’aide. Le compteur est masqué aux lecteurs d’écran, qui le reliraient à chaque frappe ; le champ est relié à la place à une phrase fixe (« 350 caractères maximum. »). Essais TalkBack et VoiceOver à effectuer.',
      },
    },
  },
}

export const Email: Story = {
  args: {
    label: 'Adresse email',
    ariaLabel: 'Adresse email',
    type: 'email',
    name: 'email',
    autocomplete: 'email',
    inputmode: 'email',
    placeholder: 'nom@exemple.fr',
    help: 'Exemple : nom@exemple.fr',
    error: 'Saisissez une adresse email complète.',
  },
}

export const Date: Story = {
  args: {
    label: 'Date de naissance',
    ariaLabel: 'Date de naissance',
    type: 'date',
    placeholder: undefined,
    name: 'birthDate',
    autocomplete: 'bday',
    required: true,
    help: 'Renseignez votre date de naissance.',
    error: 'Vérifiez votre date de naissance.',
    showHelp: true,
  },
  parameters: {
    docs: {
      description: {
        story:
          'Le sélecteur et le format affiché dépendent du navigateur et du système. v-model contient une chaîne YYYY-MM-DD ou une chaîne vide, sans conversion de fuseau. Les attributs natifs min et max sont transmis au champ : `<BaseInput v-model="birthDate" type="date" label="Date de naissance" autocomplete="bday" max="2026-10-25" />` (borne illustrative fournie par le formulaire). La règle de majorité reste dans le formulaire et côté serveur. Vérifier le sélecteur dans les WebViews Android/iOS ; Storybook sur ordinateur ne reproduit pas leur comportement.',
      },
    },
  },
}

export const DateError: Story = {
  name: 'Date en erreur',
  args: { ...Date.args, modelValue: '1996-02-29', showError: true },
}

export const Time: Story = {
  name: 'Heure',
  args: {
    label: 'De',
    ariaLabel: 'De',
    type: 'time',
    placeholder: undefined,
    name: 'startTime',
    clearable: false,
    required: true,
    help: undefined,
    error: 'Indiquez une heure de début.',
  },
  parameters: {
    docs: {
      description: {
        story:
          'Le sélecteur d’heure natif du système s’ouvre au toucher. v-model contient une chaîne HH:MM (24 h) ou une chaîne vide, sans date ni fuseau : c’est le formulaire qui la combine avec le jour choisi. `<BaseInput v-model="startTime" type="time" label="De" :clearable="false" />`. Vérifier le sélecteur dans les WebViews Android/iOS ; Storybook sur ordinateur ne reproduit pas leur comportement.',
      },
    },
  },
}

export const Password: Story = {
  name: 'Mot de passe',
  args: {
    type: 'password',
    label: 'Mot de passe',
    ariaLabel: 'Mot de passe',
    name: 'password',
    autocomplete: 'current-password',
    placeholder: undefined,
    clearable: false,
    help: 'Utilisez le mot de passe associé à votre compte.',
    error: 'Vérifiez votre mot de passe.',
  },
  parameters: {
    docs: {
      description: {
        story:
          '`<BaseInput v-model="password" type="password" label="Mot de passe" autocomplete="current-password" :clearable="false" />`. Masqué au départ ; le bouton œil fermé/œil ouvert (Afficher/Masquer pour les lecteurs d’écran) conserve la valeur et le focus du bouton. Connexion : current-password ; inscription/changement : new-password via Controls. Retour masqué après vidage, reset, désactivation ou changement de type. Readonly permet la consultation, disabled bloque la bascule. Le reset natif synchronise le modèle et respecte son annulation. Aucun contrôle de complexité ni journalisation. Utiliser uniquement des données fictives dans Storybook ; essais Android/iOS, lecteurs d’écran et gestionnaires de mots de passe réels à effectuer.',
      },
    },
  },
}
