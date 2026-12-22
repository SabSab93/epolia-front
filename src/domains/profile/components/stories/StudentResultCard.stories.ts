import type { Meta, StoryObj } from '@storybook/vue3'
import portrait from '@/assets/images/avatar-lucas-demo.png'
import StudentResultCard from '@/domains/profile/components/StudentResultCard.vue'

const meta = {
  title: 'Accueil/Carte étudiant',
  id: 'student-result-card',
  component: StudentResultCard,
  parameters: { layout: 'fullscreen' },
  decorators: [
    () => ({
      template: '<div class="mx-auto max-w-[24.375rem] bg-epolia-page p-epolia-md"><story /></div>',
    }),
  ],
  args: {
    student: {
      publicIdentity: { firstName: 'Lucas', lastNameInitial: 'M', city: 'Île Verte' },
      services: [
        { id: 'one', label: 'Montage de meubles', priceCents: 1600, pricingType: 'HOURLY' },
        { id: 'two', label: 'Déménagement', priceCents: 1600, pricingType: 'HOURLY' },
      ],
      photoUrl: portrait,
      verified: true,
      reviews: { average: 4.9, count: 32 },
      education: 'Licence LEA Prépa Ébénisterie',
      availability: 'Disponible le week-end',
    },
  },
} satisfies Meta<typeof StudentResultCard>

export default meta
export const Complete: StoryObj<typeof meta> = { name: 'Maquette de Lucas' }
export const LongEducation: StoryObj<typeof meta> = {
  name: 'Formation longue sans avis',
  args: {
    student: {
      publicIdentity: {
        firstName: 'Clara',
        lastNameInitial: 'M',
        city: 'Grenoble',
        travelRadiusKm: 10,
      },
      education: 'designer en aménagement intérieur et scénographie',
      services: [
        {
          id: 'one',
          label: 'Conseil en décoration intérieure',
          priceCents: 14500,
          pricingType: 'HOURLY',
        },
      ],
    },
  },
}
export const Defaults: StoryObj<typeof meta> = {
  name: 'Données publiques actuelles',
  args: {
    student: {
      publicIdentity: {
        firstName: 'Lucas',
        lastNameInitial: 'M',
        city: 'Grenoble',
        travelRadiusKm: 10,
      },
      services: meta.args.student.services,
    },
  },
}
