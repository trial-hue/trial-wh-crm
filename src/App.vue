<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from './keys'

const store = useStore()
const route = useRoute()
const isManager = computed(() => route.name === 'manager')

const repLinks = [
  { to: '/', label: 'My day', icon: 'M3 12l9-9 9 9M5 10v10h14V10' },
  { to: '/visit', label: 'Log a visit', icon: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3' },
  { to: '/talking-points', label: 'Talking points', icon: 'M4 5h16v11H8l-4 4V5z' },
]
</script>

<template>
  <div class="min-h-screen flex flex-col md:flex-row overflow-x-hidden">
    <aside class="hidden md:flex md:w-60 md:min-h-screen bg-forest text-white flex-col shrink-0 sticky top-0 h-screen">
      <div class="px-5 py-5 flex items-center gap-3">
        <div class="h-9 w-9 rounded-xl bg-fox grid place-items-center text-lg">🦊</div>
        <div class="leading-tight">
          <div class="font-serif text-lg font-semibold">Fox &amp; Fable</div>
          <div class="text-[11px] uppercase tracking-widest text-white/60">Field</div>
        </div>
      </div>
      <nav class="flex md:flex-col gap-1 px-3 md:py-2 overflow-x-auto">
        <div class="hidden md:block px-3 pt-2 pb-1 text-[10px] uppercase tracking-widest text-white/40">Rep</div>
        <RouterLink v-for="l in repLinks" :key="l.to" :id="`nav-${l.label.replace(/\s/g, '-').toLowerCase()}`" :to="l.to"
          class="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-white/80 hover:bg-white/10 whitespace-nowrap"
          exact-active-class="!bg-white/15 !text-white">
          <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path :d="l.icon" stroke-linecap="round" stroke-linejoin="round" /></svg>
          {{ l.label }}
        </RouterLink>
        <div class="hidden md:block px-3 pt-4 pb-1 text-[10px] uppercase tracking-widest text-white/40">Sales lead</div>
        <RouterLink id="nav-manager" to="/manager" class="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-white/80 hover:bg-white/10 whitespace-nowrap"
          exact-active-class="!bg-white/15 !text-white">
          <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" stroke-linecap="round" /></svg>
          Team &amp; accounts
        </RouterLink>
      </nav>
      <div v-if="!isManager" class="hidden md:block mt-auto p-4">
        <label class="text-[10px] uppercase tracking-widest text-white/40" for="rep-switcher">Signed in as</label>
        <select id="rep-switcher" class="mt-1 w-full rounded-lg bg-white/10 px-2 py-2 text-sm text-white outline-none"
          :value="store.state.repId" @change="store.setRep(($event.target as HTMLSelectElement).value)">
          <option v-for="r in store.state.reps" :key="r.id" :value="r.id" class="text-ink">{{ r.name }}</option>
        </select>
      </div>
    </aside>
    <header class="md:hidden sticky top-0 z-[1000] bg-forest text-white flex items-center gap-3 px-4 py-3">
      <div class="h-8 w-8 rounded-lg bg-fox grid place-items-center">🦊</div>
      <div class="font-serif font-semibold">Fox &amp; Fable</div>
      <select v-if="!isManager" id="rep-switcher-mobile" class="ml-auto rounded-lg bg-white/10 px-2 py-1.5 text-sm text-white outline-none"
        :value="store.state.repId" @change="store.setRep(($event.target as HTMLSelectElement).value)">
        <option v-for="r in store.state.reps" :key="r.id" :value="r.id" class="text-ink">{{ r.name }}</option>
      </select>
    </header>
    <main class="flex-1 min-w-0 pb-24 md:pb-0">
      <div v-if="store.state.error" class="m-6 card p-4 text-sm text-red-700">{{ store.state.error }}</div>
      <div v-else-if="!store.state.loaded" class="p-10 text-muted">Loading your day…</div>
      <RouterView v-else />
    </main>
    <nav class="md:hidden fixed bottom-0 inset-x-0 z-[1000] bg-white border-t border-line grid grid-cols-4 pb-[env(safe-area-inset-bottom)]" id="mobile-nav">
      <RouterLink v-for="l in [...repLinks, { to: '/manager', label: 'Team', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' }]" :key="l.to" :to="l.to"
        class="flex flex-col items-center gap-1 py-2.5 text-[11px] text-muted" exact-active-class="!text-forest font-semibold">
        <svg class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path :d="l.icon" stroke-linecap="round" stroke-linejoin="round" /></svg>
        {{ l.label.replace('Talking points', 'Script').replace('Log a visit', 'Log visit') }}
      </RouterLink>
    </nav>
  </div>
</template>
