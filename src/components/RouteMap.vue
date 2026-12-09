<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'

export interface MapPin {
  id: string
  lat: number
  lng: number
  label: string
  kind: 'stop' | 'lead' | 'home'
  seq?: number
}

const props = defineProps<{ pins: MapPin[] }>()
const emit = defineEmits<{ select: [id: string] }>()
const el = ref<HTMLDivElement | null>(null)
let map: L.Map | null = null
let layer: L.LayerGroup | null = null

function icon(pin: MapPin): L.DivIcon {
  if (pin.kind === 'stop') {
    return L.divIcon({ className: '', iconSize: [28, 28], iconAnchor: [14, 14],
      html: `<div style="width:28px;height:28px;border-radius:999px;background:#1f3a2e;color:#fff;display:grid;place-items:center;font:600 12px Inter;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.25)">${pin.seq ?? ''}</div>` })
  }
  if (pin.kind === 'home') {
    return L.divIcon({ className: '', iconSize: [14, 14], iconAnchor: [7, 7],
      html: '<div style="width:14px;height:14px;border-radius:4px;background:#6f6a5f;border:2px solid #fff"></div>' })
  }
  return L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8],
    html: '<div style="width:16px;height:16px;border-radius:999px;background:#d2602a;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.25)"></div>' })
}

function render(): void {
  if (!map || !layer) return
  layer.clearLayers()
  const stops = props.pins.filter((p) => p.kind === 'stop').sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
  if (stops.length > 1) {
    L.polyline(stops.map((s) => [s.lat, s.lng] as L.LatLngTuple), { color: '#1f3a2e', weight: 3, opacity: 0.7, dashArray: '6 6' }).addTo(layer)
  }
  for (const pin of props.pins) {
    L.marker([pin.lat, pin.lng], { icon: icon(pin) }).bindTooltip(pin.label).on('click', () => emit('select', pin.id)).addTo(layer)
  }
  if (props.pins.length > 0) {
    map.fitBounds(L.latLngBounds(props.pins.map((p) => [p.lat, p.lng] as L.LatLngTuple)), { padding: [30, 30], maxZoom: 14 })
  }
}

onMounted(() => {
  if (!el.value) return
  map = L.map(el.value, { zoomControl: true, scrollWheelZoom: false }).setView([51.51, -0.12], 11)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors', maxZoom: 19,
  }).addTo(map)
  layer = L.layerGroup().addTo(map)
  render()
  setTimeout(() => { map?.invalidateSize(); render() }, 250)
})
watch(() => props.pins, render, { deep: true })
onBeforeUnmount(() => map?.remove())
</script>

<template>
  <div ref="el" class="h-full w-full rounded-2xl overflow-hidden" />
</template>
