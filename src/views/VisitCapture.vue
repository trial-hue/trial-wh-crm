<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useApi, useStore } from '../keys'
import { today } from '../data/store'
import { TENANT_ID } from '../data/supabaseSource'
import { addDays, toIsoDate } from '../domain/dates'
import { emptyVisitFields, FIELD_META, mergeFields, missingRequiredFields, questionsFor, REQUIRED_FIRST_VISIT, validateNextTouch, type FieldKey, type FieldMeta } from '../domain/visitFields'
import { createRecogniser, type Recogniser } from '../domain/speech'
import type { VisitFields } from '../domain/types'
import { suggestBasket } from '../domain/basket'
import BasketCard from '../components/BasketCard.vue'

const SAMPLE = `Just left Chapter and Vine in Highbury. Spoke to Olu, he owns it and makes all the buying decisions. They're mostly literary fiction, medium sized, maybe 900 square feet. They buy almost everything from Gardners on about 40 percent, plus a bit direct from Faber and Penguin. They like Gardners' range and that it's all on the Gardlink till, and they like the returns. What they don't like: deliveries have been late twice this month, the website is clunky, and the rep never visits. They order online through Gardlink twice a week. They do use returns, probably 5 percent of stock. Main worry is that we only have 60k titles and he doesn't want two systems. I think they'd spend about 40 grand a year. Next step is I send him the delivery scorecard and a trial order for the Christmas literary fiction table.`

const store = useStore()
const api = useApi()
const route = useRoute()
const router = useRouter()
const s = store.state
const now = today()

const accountId = ref<string>(typeof route.query.account === 'string' ? route.query.account : '')
const leadId = ref<string>(typeof route.query.lead === 'string' ? route.query.lead : '')
const transcript = ref('')
const interim = ref('')
const fields = ref<VisitFields>(emptyVisitFields())
const extracted = ref(false)
const busy = ref(false)
const error = ref<string | null>(null)
const saved = ref(false)
const nextTouch = ref(toIsoDate(addDays(now, 7)))
const listening = ref(false)
let recogniser: Recogniser | null = null

const myAccounts = computed(() => s.accounts.filter((a) => a.rep_id === s.repId))
const myLeads = computed(() => s.leads.filter((l) => l.assigned_rep_id === s.repId))
const account = computed(() => s.accounts.find((a) => a.id === accountId.value) ?? null)
const lead = computed(() => s.leads.find((l) => l.id === leadId.value) ?? null)
const isFirstVisit = computed(() => account.value === null || account.value.status === 'prospect')

watch([account, lead], () => {
  const name = account.value?.name ?? lead.value?.name ?? null
  if (name) fields.value = { ...fields.value, shop_name: name }
  if (account.value) fields.value = { ...fields.value, specialism: fields.value.specialism ?? account.value.specialism, shop_size: fields.value.shop_size ?? account.value.size }
}, { immediate: true })

const missing = computed(() => missingRequiredFields(fields.value))
const questions = computed(() => questionsFor(missing.value))
const touch = computed(() => validateNextTouch(nextTouch.value, now))
const canSave = computed(() => extracted.value && touch.value.ok && (!isFirstVisit.value || missing.value.length === 0))
const basket = computed(() => suggestBasket({ specialism: fields.value.specialism, size: fields.value.shop_size, gardnersDiscountPct: fields.value.gardners_discount_pct, month: now.getMonth() + 1 }))
const filledCount = computed(() => FIELD_META.filter((m) => !isBlankValue(fields.value[m.key])).length)

function isBlankValue(v: VisitFields[FieldKey]): boolean {
  return v === null || (Array.isArray(v) && v.length === 0) || v === ''
}
function isRequired(key: FieldKey): boolean {
  return (REQUIRED_FIRST_VISIT as readonly FieldKey[]).includes(key)
}
function display(meta: FieldMeta): string {
  const v = fields.value[meta.key]
  if (v === null) return ''
  if (Array.isArray(v)) return v.join(', ')
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  return String(v)
}
function update(meta: FieldMeta, raw: string): void {
  const text = raw.trim()
  let value: VisitFields[FieldKey] = null
  if (text !== '') {
    if (meta.kind === 'list') value = text.split(',').map((x) => x.trim()).filter(Boolean)
    else if (meta.kind === 'number') value = Number.isFinite(Number(text.replace(/[£,%]/g, ''))) ? Number(text.replace(/[£,%]/g, '')) : null
    else if (meta.kind === 'boolean') value = /^y/i.test(text)
    else if (meta.kind === 'size') value = (['small', 'medium', 'large'] as const).find((x) => x === text.toLowerCase()) ?? null
    else value = text
  }
  fields.value = { ...fields.value, [meta.key]: value }
}

function toggleDictation(): void {
  if (listening.value) {
    recogniser?.stop()
    return
  }
  recogniser = createRecogniser((finalText, interimText) => {
    if (finalText) transcript.value = `${transcript.value} ${finalText}`.trim()
    interim.value = interimText
  }, () => {
    listening.value = false
    interim.value = ''
  })
  if (!recogniser) {
    error.value = 'Dictation isn\'t available in this browser. Try Chrome or Safari, or paste your notes.'
    return
  }
  listening.value = true
  recogniser.start()
}
onBeforeUnmount(() => recogniser?.stop())

async function fillFromNotes(): Promise<void> {
  if (!transcript.value.trim()) return
  busy.value = true
  error.value = null
  try {
    const res = await api.extract(transcript.value, toIsoDate(now))
    fields.value = mergeFields(fields.value, res.fields)
    if (res.suggested_next_touch) nextTouch.value = res.suggested_next_touch
    extracted.value = true
  } catch {
    error.value = 'Couldn\'t read the notes just now. You can fill the fields in by hand.'
    extracted.value = true
  } finally {
    busy.value = false
  }
}

async function save(): Promise<void> {
  if (!canSave.value || !touch.value.ok) return
  busy.value = true
  try {
    await store.saveVisit({
      tenant_id: TENANT_ID,
      rep_id: s.repId,
      account_id: account.value?.id ?? null,
      lead_id: lead.value?.id ?? null,
      shop_name: fields.value.shop_name ?? 'Unknown shop',
      transcript: transcript.value,
      fields: fields.value,
      next_touch: touch.value.date,
    })
    if (account.value) await store.setFollowUp(account.value.id, touch.value.date, fields.value.next_step ?? 'Follow up')
    saved.value = true
  } catch {
    error.value = 'Saving failed. Check your connection and try again.'
  } finally {
    busy.value = false
  }
}

function reset(): void {
  transcript.value = ''
  fields.value = emptyVisitFields()
  extracted.value = false
  saved.value = false
  accountId.value = ''
  leadId.value = ''
}
</script>

<template>
  <div class="p-5 md:p-8 max-w-[1200px] mx-auto space-y-6">
    <header>
      <div class="label">After the visit</div>
      <h1 class="font-serif text-2xl md:text-4xl font-semibold mt-1">Log a visit</h1>
      <p class="text-muted mt-1">Talk it through like you would to a colleague. We'll fill in the form and tell you what's missing.</p>
    </header>

    <div v-if="saved" class="grid lg:grid-cols-2 gap-6 items-start">
    <div id="visit-saved" class="card p-6 border-moss bg-green-50">
      <div class="font-serif text-2xl font-semibold">Visit saved</div>
      <p class="text-muted mt-1">{{ fields.shop_name }} · next touch {{ touch.ok ? new Date(touch.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '' }}. It's on your day plan.</p>
      <div class="mt-4 flex gap-2">
        <button class="btn-primary" @click="reset">Log another</button>
        <button class="btn-ghost" @click="router.push('/')">Back to my day</button>
      </div>
      <p class="text-sm text-muted mt-4">Leave them with a trial order. This one is sized for a {{ fields.shop_size ?? 'small' }} {{ fields.specialism ?? 'general' }} shop.</p>
    </div>
    <BasketCard :basket="basket" :shop-name="fields.shop_name ?? 'This shop'" />
    </div>

    <div v-else class="grid lg:grid-cols-2 gap-6">
      <section class="card p-5 space-y-4">
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="block">
            <span class="label">Shop you visited</span>
            <select id="visit-account" v-model="accountId" class="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm" @change="leadId = ''">
              <option value="">New shop / not listed</option>
              <option v-for="a in myAccounts" :key="a.id" :value="a.id">{{ a.name }} ({{ a.area }})</option>
            </select>
          </label>
          <label class="block">
            <span class="label">Or a new opening</span>
            <select id="visit-lead" v-model="leadId" class="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm" @change="accountId = ''">
              <option value="">—</option>
              <option v-for="l in myLeads" :key="l.id" :value="l.id">{{ l.name }}</option>
            </select>
          </label>
        </div>

        <div>
          <div class="flex items-center justify-between">
            <span class="label">Your notes</span>
            <button id="visit-sample" class="text-xs text-forest hover:underline" @click="transcript = SAMPLE; accountId = 'acc-08'">Use a sample visit</button>
          </div>
          <div class="mt-1 relative">
            <textarea id="visit-transcript" v-model="transcript" rows="11" placeholder="e.g. Spoke to the owner, they buy from Gardners on 40%..."
              class="w-full rounded-xl border border-line bg-paper/40 p-3 text-sm leading-relaxed outline-none focus:border-forest" />
            <div v-if="interim" class="absolute bottom-3 left-3 right-3 text-sm text-muted italic">{{ interim }}</div>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button id="visit-dictate" class="btn flex-1 sm:flex-none !py-3 sm:!py-2" :class="listening ? 'bg-red-600 text-white' : 'btn-ghost'" @click="toggleDictation">
            <span class="h-2.5 w-2.5 rounded-full" :class="listening ? 'bg-white animate-pulse' : 'bg-red-500'" />
            {{ listening ? 'Stop dictating' : 'Dictate' }}
          </button>
          <button id="visit-fill" class="btn-primary flex-1 sm:flex-none !py-3 sm:!py-2" :disabled="busy || !transcript.trim()" @click="fillFromNotes">
            {{ busy ? 'Reading your notes…' : 'Fill in the form' }}
          </button>
        </div>
        <p v-if="error" class="text-sm text-fox">{{ error }}</p>
      </section>

      <section class="card p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="font-serif text-xl font-semibold">Shop details</h2>
          <span class="text-xs text-muted">{{ filledCount }} of {{ FIELD_META.length }} filled</span>
        </div>

        <div v-if="extracted && isFirstVisit && questions.length" id="visit-questions" class="rounded-xl bg-amber-50 border border-amber-200 p-3">
          <div class="text-sm font-semibold text-amber-900">Before you save, we still need:</div>
          <ul class="mt-2 space-y-2">
            <li v-for="q in questions" :key="q.field">
              <label class="text-sm text-amber-900">{{ q.question }}</label>
              <input :id="`answer-${q.field}`" class="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-sm"
                @change="update(FIELD_META.find((m) => m.key === q.field)!, ($event.target as HTMLInputElement).value)" />
            </li>
          </ul>
        </div>

        <div class="grid sm:grid-cols-2 gap-x-4 gap-y-3" id="visit-fields">
          <label v-for="m in FIELD_META" :key="m.key" class="block" :class="m.kind === 'list' ? 'sm:col-span-2' : ''">
            <span class="text-xs font-medium" :class="isRequired(m.key) && isFirstVisit ? 'text-ink' : 'text-muted'">
              {{ m.label }}<span v-if="isRequired(m.key) && isFirstVisit" class="text-fox"> *</span>
            </span>
            <input :id="`field-${m.key}`" :value="display(m)" @change="update(m, ($event.target as HTMLInputElement).value)"
              class="mt-0.5 w-full rounded-lg border px-3 py-1.5 text-sm outline-none focus:border-forest"
              :class="isBlankValue(fields[m.key]) ? 'border-line bg-white' : 'border-moss/40 bg-green-50/50'" />
          </label>
        </div>

        <div class="rounded-xl border border-line p-3">
          <label class="block">
            <span class="label">Next touch</span>
            <input id="visit-next-touch" v-model="nextTouch" type="date" class="mt-1 rounded-lg border border-line px-3 py-1.5 text-sm" />
          </label>
          <p class="text-xs mt-1" :class="touch.ok ? 'text-muted' : 'text-fox'">
            {{ touch.ok ? (touch.date !== nextTouch ? `That's a weekend, so we'll book ${touch.date}.` : 'We\'ll remind you and put it on your route.') : touch.message }}
          </p>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center gap-3">
          <button id="visit-save" class="btn-fox !py-3 sm:!py-2" :disabled="!canSave || busy" @click="save">Save visit</button>
          <span v-if="!extracted" class="text-xs text-muted">Add your notes and fill in the form first.</span>
          <span v-else-if="isFirstVisit && missing.length" class="text-xs text-muted">{{ missing.length }} required {{ missing.length === 1 ? 'answer' : 'answers' }} left for a first visit.</span>
        </div>
      </section>
    </div>
  </div>
</template>
