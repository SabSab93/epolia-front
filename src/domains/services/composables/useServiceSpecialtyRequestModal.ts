import { ref, watch, type Ref } from 'vue'

export function useServiceSpecialtyRequestModal(open: Ref<boolean>) {
  const name = ref('')
  const description = ref('')

  watch(open, (isOpen) => {
    if (isOpen) {
      name.value = ''
      description.value = ''
    }
  })

  return { name, description }
}
