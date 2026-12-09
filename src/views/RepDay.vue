<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useStore } from '../keys'
import { today } from '../data/store'
import { accountsNeedingAttention, assessAccount } from '../domain/accountHealth'
import { distanceKm } from '../domain/geo'
import { gbp, STAGE_LABELS, titleCase } from '../domain/format'
import type { Lead } from '../domain/types'
import RouteMap, { type MapPin } from '../components/RouteMap.vue'
import Sparkline from '../components/Sparkline.vue'
import StatTile from '../components/StatTile.vue'

const store = useStore()
const router = useRouter()
const now = today()
const rep = store.rep
const s = store.state

const myAccounts = computed(() => s.accounts.filter((a) => a.rep_id === s.repId))
const attention = computed(() => accountsNeedingAttention(myAccounts.value, s.orders, now))
const stops = computed(() =>
  s.stops.filter((st) => st.rep_id === s.repId).map((st) => {
    const account = s.accounts.find((a) => a.id === st.account_id)
    return { ...st, account, health: account ? assessAccount(account, s.orders, now) : null }
  }),
)
const deals = computed(() => s.deals.filter((d) => d.rep_id === s.repId && d.stage !== 'lost'))
const openPipeline = computed(() => deals.value.filter((d) => d.stage !== 'won').reduce((sum, d) => sum + Number(d.value_gbp), 0))

const NEARBY_KM = 25
const leadFilter = ref<'nearby' | 'mine'>('nearby')
const nearbyLeads = computed(() => {
  const r = rep.value
  if (!r) return []
  return s.leads
    .filter((l): l is Lead & { lat: number; lng: number } => l.lat !== null && l.lng !== null && l.status === 'new')
    .map((l) => ({ lead: l, km: distanceKm(r.home_lat, r.home_lng, l.lat, l.lng) }))
    .filter((x) => x.km <= NEARBY_KM)
    .sort((a, b) => (a.lead.fit === b.lead.fit ? a.km - b.km : a.lead.fit === 'Likely' ? -1 : 1))
})
const myLeads = computed(() => s.leads.filter((l) => l.assigned_rep_id === s.repId))

const pins = computed<MapPin[]>(() => {
  const list: MapPin[] = stops.value
    .filter((st) => st.account)
    .map((st) => ({ id: st.account_id, lat: st.account!.lat, lng: st.account!.lng, label: `${st.planned_time} · ${st.account!.name}`, kind: 'stop', seq: st.seq }))
  for (const x of nearbyLeads.value.slice(0, 12)) list.push({ id: x.lead.id, lat: x.lead.lat, lng: x.lead.lng, label: `New opening: ${x.lead.name}`, kind: 'lead' })
  return list
})

const greeting = computed(() => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
})
const firstName = computed(() => rep.value?.name.split(' ')[0] ?? '')
const reasonStyle: Record<string, string> = {
  follow_up_due: 'bg-amber-100 text-amber-900',
  reorder_due: 'bg-fox-soft text-fox',
  trending_down: 'bg-red-100 text-red-800',
}

async function claim(lead: Lead): Promise<void> {
  await store.assignLead(lead, s.repId, 'claimed')
}
function logVisit(accountId: string): void {
  void router.push({ path: '/visit', query: { account: accountId } })
}
function prep(accountId: string): void {
  void router.push({ path: '/talking-points', query: { account: accountId } })
}
</script>

<template>
  <div class="p-5 md:p-8 max-w-[1400px] mx-auto space-y-6">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div class="label">{{ now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) }} · {{ rep?.territory }}</div>
        <h1 id="day-greeting" class="font-serif text-2xl md:text-4xl font-semibold mt-1">{{ greeting }}, {{ firstName }}</h1>
        <p class="text-muted mt-1">{{ stops.length }} shops on your route today and {{ attention.length }} accounts to look at.</p>
      </div>
      <div class="hidden md:flex gap-2">
        <RouterLink to="/visit" class="btn-fox" id="cta-log-visit">Log a visit</RouterLink>
      </div>
    </header>

    <section class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <StatTile label="Visits today" :value="String(stops.length)" :sub="stops[0] ? `First at ${stops[0].planned_time}` : ''" />
      <StatTile label="Needs attention" :value="String(attention.length)" sub="Reorders, falls and follow-ups" tone="bad" />
      <StatTile label="Open deals" :value="gbp(openPipeline)" :sub="`${deals.filter((d) => d.stage !== 'won').length} shops in progress`" />
      <StatTile label="New openings nearby" :value="String(nearbyLeads.length)" :sub="`Within ${NEARBY_KM} km of you`" tone="good" />
    </section>

    <section class="grid lg:grid-cols-5 gap-6">
      <div class="lg:col-span-3 card p-4 flex flex-col">
        <div class="flex items-center justify-between mb-3">
          <h2 class="font-serif text-xl font-semibold">Today's route</h2>
          <div class="flex items-center gap-3 text-xs text-muted">
            <span class="flex items-center gap-1"><span class="h-3 w-3 rounded-full bg-forest inline-block" /> Visit</span>
            <span class="flex items-center gap-1"><span class="h-3 w-3 rounded-full bg-fox inline-block" /> New opening</span>
          </div>
        </div>
        <div class="h-[240px] md:h-[340px]"><RouteMap :pins="pins" /></div>
        <ol class="mt-4 divide-y divide-line" id="route-list">
          <li v-for="st in stops" :key="st.id" class="py-3 flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-2">
            <div class="h-8 w-8 shrink-0 rounded-full bg-forest text-white grid place-items-center text-sm font-semibold">{{ st.seq }}</div>
            <div class="w-14 text-sm font-semibold tabular-nums">{{ st.planned_time }}</div>
            <div class="min-w-0 flex-1">
              <div class="font-medium truncate"><RouterLink :to="`/accounts/${st.account_id}`" class="hover:underline">{{ st.account?.name }}</RouterLink> <span class="text-muted font-normal">· {{ st.account?.area }}</span></div>
              <div class="text-sm text-muted truncate">{{ st.purpose }}</div>
            </div>
            <Sparkline v-if="st.health && st.account?.status === 'customer'" :values="st.health.weeklyRevenue" :tone="st.health.trendPct < -10 ? 'down' : st.health.trendPct > 10 ? 'up' : 'flat'" class="hidden sm:block" />
            <div class="flex gap-2 w-full sm:w-auto pl-12 sm:pl-0">
              <button class="btn-ghost !px-4 !py-2 flex-1 sm:flex-none" @click="prep(st.account_id)">Prep</button>
              <button class="btn-primary !px-4 !py-2 flex-1 sm:flex-none" @click="logVisit(st.account_id)">Log visit</button>
            </div>
          </li>
        </ol>
      </div>

      <div class="lg:col-span-2 card p-4">
        <h2 class="font-serif text-xl font-semibold mb-3">Needs your attention</h2>
        <div v-if="attention.length === 0" class="text-muted text-sm">All your accounts look healthy.</div>
        <ul class="space-y-3" id="attention-list">
          <li v-for="h in attention" :key="h.account.id" class="rounded-xl border border-line p-3 hover:bg-paper">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="font-medium"><RouterLink :to="`/accounts/${h.account.id}`" class="hover:underline">{{ h.account.name }}</RouterLink>
                  <span v-if="h.account.is_key_account" class="chip bg-forest text-white ml-1">Key</span>
                </div>
                <div class="text-xs text-muted">{{ h.account.area }} · {{ titleCase(h.account.status) }} · {{ h.account.owner_name }}</div>
              </div>
              <Sparkline v-if="h.account.status === 'customer'" :values="h.weeklyRevenue" :tone="h.trendPct < -10 ? 'down' : 'flat'" :width="72" />
            </div>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <span v-for="r in h.reasons" :key="r.kind" class="chip" :class="reasonStyle[r.kind]">{{ r.label }}</span>
            </div>
            <div class="mt-2 flex gap-2">
              <button class="text-xs font-medium text-forest hover:underline" @click="prep(h.account.id)">Talking points →</button>
              <button class="text-xs font-medium text-forest hover:underline" @click="logVisit(h.account.id)">Log a visit →</button>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <section class="grid lg:grid-cols-5 gap-6">
      <div class="lg:col-span-2 card p-4">
        <h2 class="font-serif text-xl font-semibold mb-3">My deals</h2>
        <ul class="divide-y divide-line" id="deal-list">
          <li v-for="d in deals" :key="d.id" class="py-3">
            <div class="flex items-center justify-between gap-3">
              <div class="font-medium text-sm">{{ d.title }}</div>
              <div class="font-serif font-semibold">{{ gbp(Number(d.value_gbp)) }}</div>
            </div>
            <div class="mt-1 flex items-center gap-2 text-xs">
              <span class="chip" :class="d.stage === 'won' ? 'bg-green-100 text-green-800' : d.stage === 'negotiating' ? 'bg-fox-soft text-fox' : 'bg-paper-2 text-ink'">{{ STAGE_LABELS[d.stage] }}</span>
              <span class="text-muted">Next: {{ d.next_step }}</span>
            </div>
          </li>
        </ul>
      </div>

      <div class="lg:col-span-3 card p-4">
        <div class="flex flex-wrap gap-2 items-center justify-between mb-3">
          <h2 class="font-serif text-xl font-semibold">New bookshops opening near you</h2>
          <div class="flex rounded-lg border border-line p-0.5 text-xs">
            <button id="leads-tab-nearby" class="px-3 py-1 rounded-md" :class="leadFilter === 'nearby' ? 'bg-forest text-white' : ''" @click="leadFilter = 'nearby'">Nearby ({{ nearbyLeads.length }})</button>
            <button id="leads-tab-mine" class="px-3 py-1 rounded-md" :class="leadFilter === 'mine' ? 'bg-forest text-white' : ''" @click="leadFilter = 'mine'">Mine ({{ myLeads.length }})</button>
          </div>
        </div>
        <p class="text-xs text-muted mb-2">Found from Companies House registrations, local news and crowdfunders. Pick the ones you'll visit; your manager can also assign them.</p>
        <ul v-if="leadFilter === 'nearby'" class="divide-y divide-line max-h-[420px] overflow-y-auto" id="lead-list">
          <li v-for="x in nearbyLeads" :key="x.lead.id" class="py-3 flex items-start gap-3">
            <span class="chip mt-0.5" :class="x.lead.fit === 'Likely' ? 'bg-green-100 text-green-800' : 'bg-paper-2 text-muted'">{{ x.lead.fit }}</span>
            <div class="min-w-0 flex-1">
              <div class="font-medium text-sm">{{ x.lead.name }} <span class="text-muted font-normal">· {{ x.lead.postcode }} · {{ x.km.toFixed(1) }} km</span></div>
              <div class="text-xs text-muted">{{ x.lead.stage }} · {{ x.lead.channel }}<span v-if="x.lead.contact"> · {{ x.lead.contact }}</span></div>
              <div class="text-xs text-muted/90 mt-0.5 line-clamp-2">{{ x.lead.detail }}</div>
            </div>
            <button class="btn-ghost !px-3 !py-2 shrink-0" :id="`claim-${x.lead.id}`" @click="claim(x.lead)">I'll visit</button>
          </li>
        </ul>
        <ul v-else class="divide-y divide-line">
          <li v-for="l in myLeads" :key="l.id" class="py-3 flex items-start gap-3">
            <span class="chip mt-0.5" :class="l.status === 'assigned' ? 'bg-amber-100 text-amber-900' : 'bg-green-100 text-green-800'">{{ l.status === 'assigned' ? 'Assigned to you' : 'Picked' }}</span>
            <div class="min-w-0 flex-1">
              <div class="font-medium text-sm">{{ l.name }} <span class="text-muted font-normal">· {{ l.town }}</span></div>
              <div class="text-xs text-muted">{{ l.detail }}</div>
            </div>
            <RouterLink :to="{ path: '/visit', query: { lead: l.id } }" class="btn-primary !px-3 !py-1.5 shrink-0">Log visit</RouterLink>
          </li>
          <li v-if="myLeads.length === 0" class="py-3 text-sm text-muted">Nothing picked yet.</li>
        </ul>
      </div>
    </section>
  </div>
</template>
