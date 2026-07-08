<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import L from 'leaflet'
import type { CollectionPoint, OptimizationResult } from '../types'

const props = defineProps<{
  points: CollectionPoint[]
  optimizationResult: OptimizationResult | null
}>()

const mapContainer = ref<HTMLElement | null>(null)
let map: L.Map | null = null
let markerGroup: L.LayerGroup | null = null
let routeLayer: L.Polyline | null = null

// Fixing leaflet default icon paths for Vite
const defaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const depotIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

L.Marker.prototype.options.icon = defaultIcon;

onMounted(() => {
  if (mapContainer.value) {
    // Inicializa o mapa focado em SP
    map = L.map(mapContainer.value).setView([-23.5505, -46.6333], 12)

    // Adiciona tileset limpo
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://carto.com/">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 20
    }).addTo(map)

    markerGroup = L.layerGroup().addTo(map)
  }
})

// Watch para desenhar pontos sempre que gerados
watch(() => props.points, (newPoints) => {
  if (!map || !markerGroup) return
  
  markerGroup.clearLayers()
  if (routeLayer) {
    map.removeLayer(routeLayer)
    routeLayer = null
  }

  if (newPoints.length === 0) return

  const bounds = L.latLngBounds([])

  newPoints.forEach((point, index) => {
    const isDepot = index === 0
    const marker = L.marker([point.lat, point.lng], {
      icon: isDepot ? depotIcon : defaultIcon,
      zIndexOffset: isDepot ? 1000 : 0
    }).bindPopup(`<b>${isDepot ? 'Depósito Central' : point.id}</b>`)
    
    markerGroup!.addLayer(marker)
    bounds.extend([point.lat, point.lng])
  })

  map.fitBounds(bounds, { padding: [50, 50] })
}, { deep: true })

// Watch para desenhar a linha da rota otimizada
watch(() => props.optimizationResult, (result) => {
  if (!map || !result) return

  if (routeLayer) {
    map.removeLayer(routeLayer)
  }

  const latlngs = result.route.map(p => [p.lat, p.lng] as L.LatLngExpression)
  
  routeLayer = L.polyline(latlngs, {
    color: '#3b82f6', // Tailwind blue-500
    weight: 4,
    opacity: 0.7,
    dashArray: '10, 10',
    lineJoin: 'round'
  }).addTo(map)

})
</script>

<template>
  <div class="relative w-full h-full rounded-xl overflow-hidden shadow-sm border border-slate-200 dark:border-slate-800 z-0">
    <div ref="mapContainer" class="w-full h-full"></div>
    <div v-if="points.length === 0" class="absolute inset-0 flex items-center justify-center bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur-sm z-[400]">
      <p class="text-slate-500 dark:text-slate-400 font-medium">Gere pontos de coleta para visualizar no mapa</p>
    </div>
  </div>
</template>
