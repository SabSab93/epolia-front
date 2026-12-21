// First import: main.css declares the order of the CSS layers (theme, base,
// components, utilities). A component style loaded before it would put
// "components" first, and Tailwind's reset (base) would then override it.
import '@/assets/main.css'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from '@/App.vue'
import { createWebHistory } from 'vue-router'
import { createAppRouter } from '@/router'
import { capturePasswordResetLink, reloadNewResetLink } from '@/domains/auth/passwordResetLink'

const themeColor = getComputedStyle(document.documentElement)
  .getPropertyValue('--color-epolia-page')
  .trim()

if (themeColor) {
  const themeMeta = document.createElement('meta')
  themeMeta.name = 'theme-color'
  themeMeta.content = themeColor
  document.head.append(themeMeta)
}

// Remove the fragment before Vue Router builds its first history entry.
capturePasswordResetLink()
window.addEventListener('hashchange', reloadNewResetLink)
const pinia = createPinia()
const router = createAppRouter(createWebHistory(import.meta.env.BASE_URL), pinia)

createApp(App).use(pinia).use(router).mount('#app')
