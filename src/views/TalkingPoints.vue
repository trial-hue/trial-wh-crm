<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useApi, useStore } from '../keys'
import { similarOutcomes, winRate, REASON_LABELS } from '../domain/winLoss'
import { OBJECTION_ANSWERS } from '../domain/objections'
import { titleCase } from '../domain/format'
import { formatShortDate } from '../domain/dates'
import type { TalkingPointsResponse } from '../data/apiClient'
import type { ShopSize } from '../domain/types'

const store = useStore()
const api = useApi()
const route = useRoute()
const s = store.state

const accountId = ref<string>(typeof route.query.account === 'string' ? route.query.account : '')
const size = ref<ShopSize>('small')
const specialism = ref('general')
const objection = ref<string>('')
const script = ref<TalkingPointsResponse | null>(null)
const loading = ref(false)

const myAccounts = computed(() => s.accounts.filter((a) => a.rep_id === s.repId && a.status !== 'customer').concat(s.accounts.filter((a) => a.rep_id === s.repId && a.status === 'customer')))
const account = computed(() => s.accounts.find((a) => a.id === accountId.value) ?? null)
const specialisms = computed(() => [...new Set(s.outcomes.map((o) => o.specialism).concat(s.accounts.map((a) => a.specialism)))].sort())
const lastVisit = computed(() => s.visits.find((v) => v.account_id === accountId.value) ?? null)

watch(account, (a) => {
  if (a) {
    size.value = a.size
    specialism.value = a.specialism
  }
  objection.value = lastVisit.value?.fields.main_objection ?? (a?.gardners_tie?.includes('Gardlink') ? 'Tied into Gardlink till' : '')
}, { immediate: true })

const similar = computed(() => similarOutcomes(s.outcomes, { size: size.value, specialism: specialism.value }, 8))
const similarWinRate = computed(() => winRate(similar.value))
const openOutcome = ref<string | null>(null)
const repName = (id: string): string => s.reps.find((r) => r.id === id)?.name ?? ''
const accountFor = (name: string): string | null => s.accounts.find((a) => a.name === name)?.id ?? null

async function generate(): Promise<void> {
  loading.value = true
  try {
    script.value = await api.talkingPoints({
      shop_name: account.value?.name ?? 'this shop',
      size: size.value,
      specialism: specialism.value,
      current_suppliers: account.value?.gardners_tie ? ['Gardners'] : [],
      main_objection: objection.value || null,
      similar_outcomes: similar.value.map((o) => ({ result: o.result, reason_code: o.reason_code, note: o.note, size: o.size, specialism: o.specialism, account_name: o.account_name })),
    })
  } catch {
    script.value = null
  } finally {
    loading.value = false
  }
}

watch([accountId, size, specialism], () => { void generate() }, { immediate: true })
</script>

<template>
  <div class="p-5 md:p-8 max-w-[1200px] mx-auto space-y-6">
    <header>
      <div class="label">Before you walk in</div>
      <h1 class="font-serif text-2xl md:text-4xl font-semibold mt-1">Talking points</h1>
      <p class="text-muted mt-1">A short script built from what's worked with shops like this one.</p>
    </header>

    <section class="card p-4 grid sm:grid-cols-4 gap-3 items-end">
      <label class="block sm:col-span-2">
        <span class="label">Shop</span>
        <select id="tp-account" v-model="accountId" class="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm">
          <option value="">Any shop (choose size and specialism)</option>
          <option v-for="a in myAccounts" :key="a.id" :value="a.id">{{ a.name }} · {{ titleCase(a.status) }}</option>
        </select>
      </label>
      <label class="block">
        <span class="label">Size</span>
        <select id="tp-size" v-model="size" class="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm">
          <option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option>
        </select>
      </label>
      <label class="block">
        <span class="label">Specialism</span>
        <select id="tp-specialism" v-model="specialism" class="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm">
          <option v-for="sp in specialisms" :key="sp" :value="sp">{{ titleCase(sp) }}</option>
        </select>
      </label>
      <label class="block sm:col-span-3">
        <span class="label">Their main worry (if you know it)</span>
        <input id="tp-objection" v-model="objection" class="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm" placeholder="e.g. Your range is too small" />
      </label>
      <button id="tp-generate" class="btn-primary" :disabled="loading" @click="generate">{{ loading ? 'Preparing…' : 'Refresh script' }}</button>
    </section>

    <div class="grid lg:grid-cols-5 gap-6">
      <section class="lg:col-span-3 card p-6" id="tp-script">
        <div v-if="loading && !script" class="text-muted">Preparing your script…</div>
        <template v-else-if="script">
          <div class="label">Open with</div>
          <p class="font-serif text-xl mt-1 leading-snug">“{{ script.opener }}”</p>
          <div class="label mt-6">Three things to land</div>
          <ol class="mt-2 space-y-3">
            <li v-for="(p, i) in script.points" :key="i" class="flex gap-3">
              <span class="h-6 w-6 shrink-0 rounded-full bg-forest text-white grid place-items-center text-xs font-semibold">{{ i + 1 }}</span>
              <span class="text-[15px] leading-relaxed">{{ p }}</span>
            </li>
          </ol>
          <div class="label mt-6">If they say…</div>
          <div class="mt-2 space-y-3">
            <div v-for="o in script.objection_replies" :key="o.objection" class="rounded-xl bg-paper p-3">
              <div class="text-sm font-semibold">“{{ o.objection }}”</div>
              <div class="text-sm mt-1 leading-relaxed">{{ o.reply }}</div>
            </div>
          </div>
          <div class="label mt-6">Close with</div>
          <p class="mt-1 text-[15px] font-medium text-forest">{{ script.close }}</p>
        </template>
      </section>

      <aside class="lg:col-span-2 space-y-6">
        <section class="card p-4">
          <div class="flex items-center justify-between">
            <h2 class="font-serif text-lg font-semibold">Shops like this</h2>
            <span class="chip bg-paper-2">{{ similarWinRate }}% won</span>
          </div>
          <ul class="mt-2 divide-y divide-line" id="tp-similar">
            <li v-for="o in similar" :key="o.id" class="py-2 text-sm">
              <button type="button" class="w-full flex gap-2 text-left" :aria-expanded="openOutcome === o.id" @click="openOutcome = openOutcome === o.id ? null : o.id">
                <span class="chip h-fit" :class="o.result === 'won' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'">{{ o.result === 'won' ? 'Won' : 'Lost' }}</span>
                <div class="flex-1 min-w-0">
                  <div class="font-medium">{{ o.account_name }}</div>
                  <div class="text-xs text-muted">{{ titleCase(o.size) }} · {{ o.specialism }} · {{ REASON_LABELS[o.reason_code] }}</div>
                </div>
                <span class="text-muted transition" :class="openOutcome === o.id ? 'rotate-90' : ''">›</span>
              </button>
              <div v-if="openOutcome === o.id" class="mt-2 ml-1 rounded-xl bg-paper-2 p-3 text-sm space-y-1 outcome-detail">
                <p>{{ o.note }}</p>
                <p v-if="o.objection" class="text-xs"><span class="label">Objection</span> “{{ o.objection }}”</p>
                <p class="text-xs text-muted">{{ o.result === 'won' ? 'Won' : 'Lost' }} by {{ repName(o.rep_id) || 'the team' }} on {{ formatShortDate(o.decided_at) }}</p>
                <RouterLink v-if="accountFor(o.account_name)" :to="`/accounts/${accountFor(o.account_name)}`" class="text-xs font-semibold text-forest underline">Open shop</RouterLink>
              </div>
            </li>
          </ul>
        </section>
        <section class="card p-4">
          <h2 class="font-serif text-lg font-semibold">Answers that work</h2>
          <div class="mt-2 space-y-3">
            <details v-for="a in OBJECTION_ANSWERS" :key="a.id" class="rounded-xl border border-line p-3 group">
              <summary class="cursor-pointer text-sm font-semibold list-none flex justify-between">“{{ a.objection }}”<span class="text-muted group-open:rotate-90 transition">›</span></summary>
              <p class="text-sm mt-2">{{ a.answer }}</p>
              <p class="text-xs text-muted mt-1">{{ a.proof }}</p>
            </details>
          </div>
        </section>
      </aside>
    </div>
  </div>
</template>
