import { computed, type ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from './keys'
import { backLinkFor, type BackLink } from './domain/backLink'

function previousPath(): string | null {
  return (window.history.state as { back?: string | null } | null)?.back ?? null
}

/** Back link to the page the person came from; going back pops history so the trail doesn't loop. */
export function useBackLink(fallback: BackLink): { back: ComputedRef<BackLink>; goBack: () => void } {
  const route = useRoute()
  const router = useRouter()
  const s = useStore().state
  const back = computed(() => {
    void route.fullPath
    return backLinkFor(previousPath(), route.fullPath, fallback, {
      repName: (id) => s.reps.find((r) => r.id === id)?.name,
      accountName: (id) => s.accounts.find((a) => a.id === id)?.name,
    })
  })
  function goBack(): void {
    if (previousPath() === back.value.to) router.back()
    else void router.push(back.value.to)
  }
  return { back, goBack }
}
