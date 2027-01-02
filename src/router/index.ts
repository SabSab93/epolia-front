import type { Pinia } from 'pinia'
import { createRouter, type RouterHistory, type RouteLocationRaw } from 'vue-router'
import HomeView from '@/HomeView.vue'
import {
  studentSteps,
  stepDestination,
  firstStudentStepDestination,
} from '@/domains/onboarding/studentSteps'
import { parseAccountRole } from '@/domains/auth/accountRole'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import { studentSectionOrigin } from '@/domains/profile/studentSections'
import { privateRedirect } from '@/router/privateRoute'
import { useAuthStore } from '@/domains/auth/stores/authStore'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    studentOnly?: boolean
    customerOnly?: boolean
    studentStep?: string
    backLink?: { to: RouteLocationRaw; label: string }
  }
}

const sectionTitles = {
  identity: 'Informations personnelles',
  studies: 'Études',
  services: 'Compétences et services',
  pricing: 'Tarifs',
}

function conversationRoute(name: string) {
  return {
    path: ':conversationId',
    name,
    meta: { title: 'Conversation' },
    props: true,
    component: () => import('@/domains/messaging/views/ConversationThread.vue'),
  }
}

export function createAppRouter(history: RouterHistory, pinia?: Pinia) {
  const router = createRouter({
    history,
    routes: [
      {
        path: '/',
        name: 'home',
        component: HomeView,
      },
      {
        path: '/etudiants/:userId',
        name: 'public-student',
        meta: { title: 'Profil étudiant' },
        props: true,
        component: () => import('@/domains/profile/views/PublicStudentProfile.vue'),
      },
      {
        path: '/inscription/choix-du-compte',
        name: 'choose-role',
        meta: { title: 'Choisir un type de compte' },
        component: () => import('@/domains/auth/views/AccountRoleSelection.vue'),
      },
      {
        path: '/inscription',
        name: 'register',
        meta: { title: 'Créer un compte' },
        component: () => import('@/domains/auth/views/RegisterView.vue'),
      },
      {
        path: '/compte/inscription/:role',
        name: 'additional-role',
        meta: { title: 'Ajouter un rôle', requiresAuth: true },
        props: (to) => ({ role: parseAccountRole(to.params.role) }),
        component: () => import('@/domains/auth/views/AdditionalRoleRegistration.vue'),
      },
      {
        path: '/compte/particulier',
        name: 'customer-account',
        meta: { title: 'Mon compte', requiresAuth: true, customerOnly: true },
        component: () => import('@/domains/profile/views/CustomerAccount.vue'),
      },
      {
        path: '/compte/particulier/messages',
        name: 'customer-messages',
        meta: { title: 'Messages', requiresAuth: true, customerOnly: true },
        props: { role: AccountRoleEnum.Customer },
        component: () => import('@/domains/messaging/views/ConversationInbox.vue'),
        children: [conversationRoute('customer-conversation')],
      },
      {
        path: '/compte/etudiant/messages',
        name: 'student-messages',
        meta: { title: 'Messages', requiresAuth: true, studentOnly: true },
        props: { role: AccountRoleEnum.Student },
        component: () => import('@/domains/messaging/views/ConversationInbox.vue'),
        children: [conversationRoute('student-conversation')],
      },
      {
        path: '/compte/particulier/mot-de-passe',
        name: 'change-password',
        meta: { title: 'Modifier mon mot de passe', requiresAuth: true, customerOnly: true },
        component: () => import('@/domains/auth/views/ChangePasswordView.vue'),
      },
      {
        path: '/compte/tableau-de-bord',
        name: 'student-dashboard',
        meta: { title: 'Tableau de bord', requiresAuth: true, studentOnly: true },
        component: () => import('@/domains/profile/views/StudentDashboard.vue'),
      },
      {
        path: '/compte/profil-etudiant',
        name: 'student-profile',
        meta: { title: 'Mon profil', requiresAuth: true, studentOnly: true },
        props: { summary: true },
        component: () => import('@/domains/profile/views/StudentDashboard.vue'),
      },
      {
        path: '/compte/modifier',
        component: () => import('@/domains/profile/views/StudentProfileSection.vue'),
        meta: { requiresAuth: true, studentOnly: true },
        redirect: { name: 'student-profile' },
        children: studentSteps.flatMap((step) => {
          if (step.id === 'summary' || step.id === 'verification') return []
          return [
            {
              path: step.id === 'studies' ? 'studies/:educationId?' : step.id,
              name: 'student-edit-' + step.id,
              component: step.component,
              props: { profileEdit: true },
              meta: { title: sectionTitles[step.id] },
            },
          ]
        }),
      },
      {
        path: '/compte/etudes/changement',
        name: 'student-change-education',
        meta: { title: 'Changer de formation', requiresAuth: true, studentOnly: true },
        component: () => import('@/domains/studies/views/StudentEducationChange.vue'),
      },
      {
        path: '/compte/justificatif/depot',
        name: 'student-deposit',
        meta: { title: 'Votre justificatif d’étudiant', requiresAuth: true, studentOnly: true },
        component: () => import('@/domains/verification/views/StudentVerificationStatus.vue'),
      },
      {
        path: '/compte/justificatif',
        name: 'student-verification-status',
        meta: { title: 'Justificatif étudiant', requiresAuth: true, studentOnly: true },
        component: () => import('@/domains/verification/views/StudentVerificationStatus.vue'),
      },
      {
        path: '/compte/parcours-etudiant/reprendre',
        name: 'student-resume',
        meta: { title: 'Reprendre votre inscription', requiresAuth: true, studentOnly: true },
        component: () => import('@/domains/onboarding/views/StudentResume.vue'),
      },
      {
        path: '/compte/parcours-etudiant',
        component: () => import('@/domains/onboarding/views/StudentOnboarding.vue'),
        meta: { requiresAuth: true, studentOnly: true },
        children: [
          {
            path: '',
            name: 'student-onboarding',
            redirect: firstStudentStepDestination,
          },
          ...studentSteps.map((step) => ({
            path: step.id,
            ...stepDestination(step.id),
            meta: { title: step.title, studentStep: step.id },
            component: step.component,
          })),
        ],
      },
      { path: '/compte/etudes', redirect: { name: 'student-studies' } },
      {
        path: '/compte/disponibilites',
        name: 'student-availabilities',
        meta: {
          title: 'Mes disponibilités',
          requiresAuth: true,
          studentOnly: true,
        },
        component: () => import('@/domains/availability/views/StudentAvailabilities.vue'),
      },
      {
        path: '/nouveau-mot-de-passe',
        name: 'reset-password',
        meta: { title: 'Nouveau mot de passe' },
        component: () => import('@/domains/auth/views/ResetPasswordView.vue'),
      },
      {
        path: '/mot-de-passe-oublie',
        name: 'forgot-password',
        meta: { title: 'Mot de passe oublié' },
        component: () => import('@/domains/auth/views/ForgotPasswordView.vue'),
      },
      {
        path: '/connexion',
        name: 'login',
        meta: { title: 'Se connecter' },
        component: () => import('@/domains/auth/views/LoginView.vue'),
      },
      {
        path: '/compte/confirmer-e-mail',
        name: 'email-verification',
        meta: { title: 'Confirmer votre adresse e-mail', requiresAuth: true },
        component: () => import('@/domains/auth/views/EmailVerificationView.vue'),
      },
    ],
  })

  router.beforeEach(async (to) => {
    if (to.name === 'register' && !parseAccountRole(to.query.role)) {
      return { name: 'choose-role' }
    }
    if (to.name === 'additional-role' && !parseAccountRole(to.params.role)) {
      return { name: 'home', replace: true }
    }
    if (to.name === 'student-availabilities') to.meta.backLink = studentSectionOrigin(to.query)
    if (to.matched.some(({ meta }) => meta.requiresAuth)) {
      const auth = useAuthStore(pinia)
      await auth.restore()
      const redirect = privateRedirect(to.name, to.meta, auth.user)
      if (redirect) return { name: redirect, replace: true }
    }
  })

  router.afterEach((to, _from, failure) => {
    if (failure) return
    // Record a switch only after all guards, including unsaved edits, have passed.
    if (to.meta.studentOnly) useAuthStore(pinia).selectProfile(AccountRoleEnum.Student)
    if (to.meta.customerOnly) useAuthStore(pinia).selectProfile(AccountRoleEnum.Customer)
    const title = to.meta.title
    document.title = typeof title === 'string' ? `${title} · Epolia` : 'Epolia'
  })

  return router
}
