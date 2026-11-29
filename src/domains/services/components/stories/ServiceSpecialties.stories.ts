import { useArgs } from 'storybook/preview-api'
import type { Meta, StoryObj } from '@storybook/vue3'
import { ref } from 'vue'
import ServiceSpecialties from '@/domains/services/components/ServiceSpecialties.vue'
import ServiceSpecialtyRequestModal from '@/domains/services/components/ServiceSpecialtyRequestModal.vue'

const domainId = '65aa6725-3216-47a7-b1c8-0dad9b38ca4f'
const meta = {
  title: 'Parcours étudiant/Prestations/Spécialités',
  component: ServiceSpecialties,
  args: {
    domainId,
    domainLabel: 'Aide informatique',
    services: [
      'Dépannage Mac et PC',
      'Installation Wi-Fi et box',
      'Initiation smartphone',
      'Sauvegarde de données',
      'Configuration imprimante',
      'Nettoyage de logiciels indésirables',
    ].map((label, index) => ({ id: String(index), domainId, label })),
    selectedIds: ['0', '1', '2'],
    recommendedIds: ['0', '3'],
  },
  render: (args) => {
    const [, updateArgs] = useArgs()
    return {
      components: { ServiceSpecialties },
      setup() {
        function toggle(id: string, checked: boolean) {
          const selected = args.selectedIds.filter((value) => value !== id)
          updateArgs({ selectedIds: checked ? [...selected, id] : selected })
        }
        return { args, toggle }
      },
      template:
        '<div class="mx-auto max-w-sm"><ServiceSpecialties v-bind="args" @toggle="toggle" /></div>',
    }
  },
} satisfies Meta<typeof ServiceSpecialties>

export default meta
export const AvecSelection: StoryObj<typeof meta> = {}
export const SansSelection: StoryObj<typeof meta> = { args: { selectedIds: [] } }

const requestDomains = [
  {
    id: 'web',
    label: 'Web et projets numériques personnels',
    services: [
      { id: 'web-service', domainId: 'web', label: 'Migration d’un site entre hébergeurs' },
    ],
  },
  {
    id: 'organisation',
    label: 'Organisation et événements privés',
    services: [
      { id: 'event-service', domainId: 'organisation', label: 'Préparer un événement familial' },
    ],
  },
]

export const DemandeDeSpecialite = {
  parameters: {
    controls: { disable: true },
    docs: { description: { story: 'Aperçu du formulaire en attendant l’API de Back #71.' } },
  },
  render: () => ({
    components: { ServiceSpecialties, ServiceSpecialtyRequestModal },
    setup() {
      const selectedIds = ref(['web-service'])
      const requestOpen = ref(false)
      const requestDomainLabel = ref('')

      function toggle(id: string, checked: boolean) {
        selectedIds.value = checked
          ? [...selectedIds.value, id]
          : selectedIds.value.filter((selectedId) => selectedId !== id)
      }

      function openRequest(domainLabel: string) {
        requestDomainLabel.value = domainLabel
        requestOpen.value = true
      }

      return { requestDomains, selectedIds, requestOpen, requestDomainLabel, toggle, openRequest }
    },
    template: `
      <div class="mx-auto grid max-w-sm gap-epolia-md">
        <ServiceSpecialties
          v-for="domain in requestDomains"
          :key="domain.id"
          :domain-id="domain.id"
          :domain-label="domain.label"
          :services="domain.services"
          :selected-ids="selectedIds"
          :recommended-ids="[]"
          can-request-specialty
          @toggle="toggle"
          @request-specialty="openRequest(domain.label)"
        />
        <ServiceSpecialtyRequestModal v-model:open="requestOpen" :domain-label="requestDomainLabel" />
      </div>
    `,
  }),
} satisfies StoryObj<typeof meta>
