<script setup lang="ts">
import { ref, onMounted, watch, onUnmounted } from 'vue'
import maplibregl from 'maplibre-gl'
import type { CollectionPoint, OptimizationResult } from '../types'
import { useTheme } from '../composables/useTheme'

const props = defineProps<{
  points: CollectionPoint[]
  optimizationResult: OptimizationResult | null
}>()

const emit = defineEmits<{
  (e: 'mapClick', lat: number, lng: number): void
}>()

const mapContainer = ref<HTMLElement | null>(null)
let map: maplibregl.Map | null = null
const markers: maplibregl.Marker[] = []
const { isDark } = useTheme()

// Estilos de mapa 3D (Carto)
const lightStyle = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json'
const darkStyle = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'

const initMap = () => {
  if (!mapContainer.value) return

  map = new maplibregl.Map({
    container: mapContainer.value,
    style: isDark.value ? darkStyle : lightStyle,
    center: [-46.6333, -23.5505], // SP
    zoom: 15,
    pitch: 60, // Inclinação 3D
    bearing: -20 // Rotação
  })

  map.on('load', () => {
    if (!map) return

    // Adiciona os prédios em 3D
    const layers = map.getStyle().layers;
    let labelLayerId;
    if (layers) {
      for (let i = 0; i < layers.length; i++) {
        const layer = layers[i];
        if (!layer) continue;
        if (layer.type === 'symbol' && layer.layout && (layer.layout as any)['text-field']) {
            labelLayerId = layer.id;
            break;
        }
      }
    }

    map.addLayer(
      {
        'id': '3d-buildings',
        'source': 'carto', // the carto style uses 'carto' as vector source usually, but let's check what source is available.
        // Carto voyager/dark-matter usually have 'openmaptiles' as source.
        'source-layer': 'building',
        'filter': ['==', 'extrude', 'true'],
        'type': 'fill-extrusion',
        'minzoom': 14,
        'paint': {
          'fill-extrusion-color': isDark.value ? '#334155' : '#cbd5e1',
          'fill-extrusion-height': [
            'interpolate', ['linear'], ['zoom'],
            14, 0,
            14.05, ['get', 'render_height']
          ],
          'fill-extrusion-base': [
            'interpolate', ['linear'], ['zoom'],
            14, 0,
            14.05, ['get', 'render_min_height']
          ],
          'fill-extrusion-opacity': 0.8
        }
      },
      labelLayerId
    );

    // Adiciona o source e layer vazios para a rota
    map.addSource('route', {
      type: 'geojson',
      lineMetrics: true, // Necessário para usar line-gradient
      data: {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: []
        }
      }
    })

    map.addLayer({
      id: 'route-line',
      type: 'line',
      source: 'route',
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-width': 6,
        'line-gradient': [
          'interpolate',
          ['linear'],
          ['line-progress'],
          0, '#22c55e', // Verde (Início)
          0.5, '#eab308', // Amarelo (Meio)
          1, '#ef4444'  // Vermelho (Fim)
        ]
      }
    })

    renderPoints()
    renderRoute()
  })

  // Emit click event to add point
  map.on('click', (e) => {
    emit('mapClick', e.lngLat.lat, e.lngLat.lng)
  })
}

const renderPoints = () => {
  if (!map) return

  // Remove os antigos
  markers.forEach(m => m.remove())
  markers.length = 0

  if (props.points.length === 0) return

  const bounds = new maplibregl.LngLatBounds()

  props.points.forEach((point, index) => {
    const isDepot = index === 0

    // Custom marker element
    const el = document.createElement('div')
    el.className = 'w-6 h-6 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-xs font-bold text-white'
    el.style.backgroundColor = isDepot ? '#ef4444' : '#3b82f6'
    if (isDepot) el.innerHTML = 'D'

    const marker = new maplibregl.Marker({ element: el })
      .setLngLat([point.lng, point.lat])
      .addTo(map!)

    markers.push(marker)
    bounds.extend([point.lng, point.lat])
  })

  if (props.points.length > 1) {
    map.fitBounds(bounds, { padding: 50, pitch: 60, maxZoom: 16 })
  } else if (props.points.length === 1) {
    const p = props.points[0]
    if (p) {
      map.flyTo({ center: [p.lng, p.lat], zoom: 15, pitch: 60 })
    }
  }
}

const renderRoute = () => {
  if (!map || !map.getSource('route')) return

  const source = map.getSource('route') as maplibregl.GeoJSONSource

  if (!props.optimizationResult) {
    source.setData({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: [] }
    })
    return
  }

  if (props.optimizationResult.geometry) {
    // Se o OSRM devolveu o traçado perfeito das ruas, usamos ele!
    source.setData({
      type: 'Feature',
      properties: {},
      geometry: props.optimizationResult.geometry
    })
  } else {
    // Fallback para linha reta se o OSRM tiver falhado
    const coordinates = props.optimizationResult.route.map(p => [p.lng, p.lat])
    
    source.setData({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates
      }
    })
  }
}

onMounted(() => {
  initMap()
})

onUnmounted(() => {
  if (map) {
    map.remove()
  }
})

// Watchers
watch(() => props.points, () => {
  renderPoints()
}, { deep: true })

watch(() => props.optimizationResult, () => {
  renderRoute()
}, { deep: true })

watch(isDark, (dark) => {
  if (map) {
    map.setStyle(dark ? darkStyle : lightStyle)
    // Recarregar os prédios 3d após mudar estilo
    setTimeout(() => {
      renderPoints()
      renderRoute()
    }, 500) // Delay pro estilo carregar
  }
})
</script>

<template>
  <div class="relative w-full h-full rounded-xl overflow-hidden shadow-sm border border-slate-200 dark:border-slate-800 z-0">
    <div ref="mapContainer" class="w-full h-full"></div>
    <div v-if="points.length === 0" class="absolute inset-0 flex items-center justify-center bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur-sm pointer-events-none z-[400]">
      <p class="text-slate-500 dark:text-slate-400 font-medium px-4 py-2 bg-white dark:bg-slate-800 rounded-lg shadow-lg">Clique em qualquer lugar do mapa para adicionar o depósito inicial.</p>
    </div>
  </div>
</template>

<style>
/* Corrige o cursor no mapa */
.maplibregl-canvas-container.maplibregl-interactive {
  cursor: crosshair;
}
</style>
