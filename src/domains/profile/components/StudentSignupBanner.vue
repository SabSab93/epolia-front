<template>
  <aside
    class="relative isolate mt-9 flex flex-col items-start gap-3.5 overflow-clip rounded-[1.75rem] bg-epolia-primary px-epolia-lg py-7 text-epolia-primary-text @max-[18rem]:px-epolia-sm"
  >
    <p
      class="flex items-center gap-epolia-xs text-xs font-bold tracking-[0.08em] uppercase @max-[14rem]:flex-wrap @max-[14rem]:tracking-normal @max-[14rem]:normal-case"
    >
      <img src="@/assets/svg/home/briefcase.svg" alt="" />
      Espace prestataires
    </p>
    <div class="flex flex-col gap-1.5">
      <BaseTitle
        level="h2"
        class="text-[1.75rem]! @max-[14rem]:text-epolia-title-sm! leading-[1.1]! font-extrabold! [font-stretch:100%]!"
        >Vous êtes<br />
        étudiant&nbsp;?</BaseTitle
      >
      <p
        class="max-w-[14rem] font-epolia-heading text-epolia-title-xs leading-[1.2] font-extrabold @max-[14rem]:text-epolia-body-small"
      >
        1 compétence, 1000 possibilités.
      </p>
    </div>
    <p class="text-[0.9375rem] leading-[1.4] @max-[14rem]:text-epolia-body-small">
      Complétez vos revenus selon vos horaires avec des missions proches de votre lieu d’études.
    </p>
    <BaseButton
      label="Devenir étudiant prestataire"
      variant="secondary"
      class="min-h-13 rounded-full border-0 px-[1.375rem] text-[0.9375rem] font-bold @max-[18rem]:px-epolia-xs @max-[14rem]:text-xs @max-[14rem]:rounded-3xl"
      @click="router.push({ name: 'register', query: { role: AccountRoleEnum.Student } })"
    >
      <template #icon-right>
        <img src="@/assets/svg/home/arrow-accent.svg" alt="" />
      </template>
    </BaseButton>
  </aside>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { AccountRoleEnum } from '@/domains/auth/models/enums/accountRole.enum'
import BaseButton from '@/shared/components/BaseButton.vue'
import BaseTitle from '@/shared/components/BaseTitle.vue'

const router = useRouter()
</script>

<style scoped>
aside {
  overflow-wrap: anywhere;
}
aside::before,
aside::after {
  content: '';
  position: absolute;
  z-index: -1;
}
aside::before {
  width: 130px;
  height: 120px;
  right: -44px;
  top: -58px;
  mask: url('@/assets/svg/home/banner-top.svg') no-repeat;
  background: var(--color-epolia-accent);
}
aside::after {
  width: 170px;
  height: 150px;
  right: -62px;
  bottom: -80px;
  mask: url('@/assets/svg/home/banner-bottom.svg') no-repeat;
  background: var(--color-epolia-secondary-hover);
}
@container (width < 18rem) {
  aside::before,
  aside::after {
    display: none;
  }
}
</style>
