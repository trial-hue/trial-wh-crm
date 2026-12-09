<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from '../keys'
import { today } from '../data/store'
import { repPerformance } from '../domain/teamStats'
import { topReasons } from '../domain/winLoss'
import { formatShortDate } from '../domain/dates'
import { gbp, titleCase } from '../domain/format'
import type { DealStage } from '../domain/types'
import Sparkline from '../components/Sparkline.vue'
import StatTile from '../components/StatTile.vue'
import { useBackLink } from '../useBackLink'

const store = useStore()
const route = useRoute()
const router = useRouter()
const s = store.state
const now = today()
const { back, goBack } = useBackLink({ to: '/manager', label: 'Team & accounts' })
const todayIso = now.toISOString().slice(0, 10)
const DAY_MS = 86_400_000

const row = computed(() => repPerformance(s.reps, s.accounts, s.orders, s.deals, s.outcomes, now).find((r) => r.rep.id === route.params.id) ?? null)
const rep = computed(() => row.value?.rep ?? null)
const customers = computed(() => [...(row.value?.health ?? [])].sort((a, b) => a.trendPct - b.trendPct))
const prospects = computed(() => s.accounts.filter((a) => a.rep_id === rep.value?.id && a.status !== 'customer'))
const accountName = (id: string): string => s.accounts.find((a) => a.id === id)?.name ?? id

const followUps = computed(() => s.accounts
  .filter((a) => a.rep_id === rep.value?.id && a.next_follow_up)
  .map((a) => ({ account: a, date: a.next_follow_up as string, overdue: (a.next_follow_up as string) < todayIso }))
  .filter((f) => new Date(f.date).getTime() <= now.getTime() + 14 * DAY_MS)
  .sort((a, b) => a.date.localeCompare(b.date)))
const reorderDue = computed(() => customers.value.filter((h) => h.reasons.some((r) => r.kind === 'reorder_due')))

const STAGE_LABELS: Record<DealStage, string> = { first_visit: 'First visit', trial_order: 'Trial order', negotiating: 'Negotiating', won: 'Won', lost: 'Lost' }
const pipeline = computed(() => s.deals
  .filter((d) => d.rep_id === rep.value?.id && d.stage !== 'won' && d.stage !== 'lost')
  .sort((a, b) => Number(b.value_gbp) - Number(a.value_gbp)))

const visits = computed(() => s.visits.filter((v) => v.rep_id === rep.value?.id))
const visits30 = computed(() => visits.value.filter((v) => new Date(v.created_at ?? 0).getTime() >= now.getTime() - 30 * DAY_MS).length)

const outcomes = computed(() => s.outcomes.filter((o) => o.rep_id === rep.value?.id))
const wins = computed(() => topReasons(outcomes.value, 'won').slice(0, 4))
const losses = computed(() => topReasons(outcomes.value, 'lost').slice(0, 4))
const wonCount = computed(() => outcomes.value.filter((o) => o.result === 'won').length)

function seeTheirDay(): void {
  if (!rep.value) return
  store.setRep(rep.value.id)
  void router.push('/')
}
</script>

<template>
  <div v-if="!s.loaded" class="p-6 text-muted">Loading…</div>
  <div v-else-if="!row || !rep" class="p-6">
    <p class="text-muted">We couldn't find that rep.</p>
    <RouterLink to="/manager" class="text-sm font-semibold text-forest underline">Back to team</RouterLink>
  </div>
  <div v-else class="p-4 md:p-8 space-y-6 max-w-6xl" id="rep-page">
    <div>
      <RouterLink :to="back.to" class="text-xs text-forest hover:underline" id="back-link" @click.prevent="goBack">← {{ back.label }}</RouterLink>
      <div class="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 class="font-serif text-3xl font-semibold">{{ rep.name }}</h1>
          <p class="text-sm text-muted">{{ rep.territory }} · {{ row.customers }} customers · {{ prospects.length }} prospects and lost</p>
        </div>
        <button id="see-their-day" class="btn-primary" @click="seeTheirDay">See their day</button>
      </div>
    </div>

    <section class="grid grid-cols-2 lg:grid-cols-5 gap-3">
      <StatTile label="Revenue, 8 weeks" :value="gbp(row.last8WeeksGbp)" :sub="`${row.trendPct >= 0 ? '+' : ''}${row.trendPct}% on the 8 before`" :tone="row.trendPct < 0 ? 'bad' : 'good'" />
      <StatTile label="Falling accounts" :value="String(row.fallingAccounts)" sub="Down 15%+ on 8 weeks" :tone="row.fallingAccounts ? 'bad' : 'neutral'" />
      <StatTile label="Open pipeline" :value="gbp(row.openPipelineGbp)" :sub="`${pipeline.length} deals`" />
      <StatTile label="Win rate" :value="`${row.winRate}%`" :sub="`${wonCount} of ${outcomes.length} decided`" />
      <StatTile label="Visits, 30 days" :value="String(visits30)" :sub="`${followUps.filter((f) => f.overdue).length} follow-ups overdue`" />
    </section>

    <section class="grid lg:grid-cols-2 gap-6">
      <div class="card p-4">
        <h2 class="font-serif text-xl font-semibold mb-3">Their customers</h2>
        <ul class="divide-y divide-line" id="rep-accounts">
          <li v-for="h in customers" :key="h.account.id" class="py-2.5 flex items-center gap-3">
            <div class="min-w-0 flex-1">
              <RouterLink :to="`/accounts/${h.account.id}`" class="font-medium text-sm hover:underline">{{ h.account.name }}</RouterLink>
              <div class="text-xs text-muted">{{ h.account.area }} · {{ h.daysSinceLastOrder === null ? 'No orders yet' : `last order ${h.daysSinceLastOrder}d ago` }}</div>
              <div v-if="h.reasons.length" class="mt-1 flex flex-wrap gap-1"><span v-for="r in h.reasons" :key="r.kind" class="chip bg-fox-soft text-fox">{{ r.label }}</span></div>
            </div>
            <Sparkline :values="h.weeklyRevenue" :tone="h.trendPct <= -15 ? 'down' : h.trendPct >= 10 ? 'up' : 'flat'" />
            <div class="w-20 text-right">
              <div class="font-serif font-semibold text-sm">{{ gbp(h.last8WeeksGbp) }}</div>
              <div class="text-xs" :class="h.trendPct < 0 ? 'text-fox' : 'text-moss'">{{ h.trendPct >= 0 ? '+' : '' }}{{ h.trendPct }}%</div>
            </div>
          </li>
          <li v-if="customers.length === 0" class="py-2 text-sm text-muted">No customers yet.</li>
        </ul>
      </div>

      <div class="space-y-6">
        <div class="card p-4">
          <h2 class="font-serif text-xl font-semibold mb-3">Due next</h2>
          <ul class="divide-y divide-line" id="rep-follow-ups">
            <li v-for="f in followUps" :key="f.account.id" class="py-2 text-sm flex justify-between gap-2">
              <div class="min-w-0">
                <RouterLink :to="`/accounts/${f.account.id}`" class="font-medium hover:underline">{{ f.account.name }}</RouterLink>
                <div v-if="f.account.follow_up_note" class="text-xs text-muted truncate">{{ f.account.follow_up_note }}</div>
              </div>
              <span class="chip h-fit shrink-0" :class="f.overdue ? 'bg-red-100 text-red-800' : 'bg-paper-2'">{{ f.overdue ? 'Overdue · ' : '' }}{{ formatShortDate(f.date) }}</span>
            </li>
            <li v-for="h in reorderDue" :key="`r-${h.account.id}`" class="py-2 text-sm flex justify-between gap-2">
              <RouterLink :to="`/accounts/${h.account.id}`" class="font-medium hover:underline">{{ h.account.name }}</RouterLink>
              <span class="chip h-fit bg-fox-soft text-fox shrink-0">Reorder due</span>
            </li>
            <li v-if="followUps.length === 0 && reorderDue.length === 0" class="py-2 text-sm text-muted">Nothing due in the next two weeks.</li>
          </ul>
        </div>

        <div class="card p-4">
          <h2 class="font-serif text-xl font-semibold mb-3">Pipeline</h2>
          <ul class="divide-y divide-line" id="rep-pipeline">
            <li v-for="d in pipeline" :key="d.id" class="py-2 text-sm flex justify-between gap-2">
              <div class="min-w-0">
                <RouterLink :to="`/accounts/${d.account_id}`" class="font-medium hover:underline">{{ accountName(d.account_id) }}</RouterLink>
                <div class="text-xs text-muted truncate">{{ STAGE_LABELS[d.stage] }}<span v-if="d.next_step"> · {{ d.next_step }}</span></div>
              </div>
              <span class="font-serif font-semibold shrink-0">{{ gbp(Number(d.value_gbp)) }}</span>
            </li>
            <li v-if="pipeline.length === 0" class="py-2 text-sm text-muted">No open deals.</li>
          </ul>
        </div>
      </div>
    </section>

    <section class="grid lg:grid-cols-2 gap-6">
      <div class="card p-4">
        <h2 class="font-serif text-xl font-semibold mb-3">Recent visits</h2>
        <ul class="divide-y divide-line" id="rep-visits">
          <li v-for="v in visits.slice(0, 8)" :key="v.id ?? v.created_at" class="py-2 text-sm">
            <div class="flex justify-between gap-2">
              <RouterLink v-if="v.account_id" :to="`/accounts/${v.account_id}`" class="font-medium hover:underline">{{ v.shop_name }}</RouterLink>
              <span v-else class="font-medium">{{ v.shop_name }}</span>
              <span class="text-xs text-muted shrink-0">{{ v.created_at ? formatShortDate(v.created_at.slice(0, 10)) : '' }}</span>
            </div>
            <div v-if="v.fields.main_objection" class="text-xs text-muted">Objection: {{ v.fields.main_objection }}</div>
            <div class="text-xs text-muted">Next: {{ v.fields.next_step ?? '—' }}</div>
          </li>
          <li v-if="visits.length === 0" class="py-2 text-sm text-muted">No visits logged.</li>
        </ul>
      </div>

      <div class="card p-4">
        <h2 class="font-serif text-xl font-semibold mb-3">Why they win and lose</h2>
        <div class="grid sm:grid-cols-2 gap-4" id="rep-reasons">
          <div>
            <div class="label mb-2">Won</div>
            <div v-for="r in wins" :key="r.code" class="mb-2">
              <div class="flex justify-between text-sm gap-2"><span>{{ r.label }}</span><span class="tabular-nums text-muted">{{ r.count }}</span></div>
              <div class="h-1.5 rounded-full bg-paper-2 mt-1"><div class="h-1.5 rounded-full bg-moss" :style="{ width: `${r.share}%` }" /></div>
            </div>
            <p v-if="wins.length === 0" class="text-sm text-muted">No wins recorded.</p>
          </div>
          <div>
            <div class="label mb-2">Lost</div>
            <div v-for="r in losses" :key="r.code" class="mb-2">
              <div class="flex justify-between text-sm gap-2"><span>{{ r.label }}</span><span class="tabular-nums text-muted">{{ r.count }}</span></div>
              <div class="h-1.5 rounded-full bg-paper-2 mt-1"><div class="h-1.5 rounded-full bg-fox" :style="{ width: `${r.share}%` }" /></div>
            </div>
            <p v-if="losses.length === 0" class="text-sm text-muted">No losses recorded.</p>
          </div>
        </div>
        <div v-if="prospects.length" class="mt-4">
          <div class="label mb-2">Prospects and lost shops</div>
          <div class="flex flex-wrap gap-1.5">
            <RouterLink v-for="a in prospects" :key="a.id" :to="`/accounts/${a.id}`" class="chip hover:underline" :class="a.status === 'lost' ? 'bg-red-100 text-red-800' : 'bg-paper-2'">{{ a.name }} · {{ titleCase(a.status) }}</RouterLink>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
