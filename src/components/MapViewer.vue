<script setup lang="ts">
import { ref, onMounted, watch, onUnmounted } from 'vue'
import maplibregl from 'maplibre-gl'
import { length, along, bearing, lineString, point as turfPoint } from '@turf/turf'
import type { CollectionPoint, OptimizationResult } from '../types'
import { useTheme } from '../composables/useTheme'

const props = defineProps<{
  points: CollectionPoint[]
  optimizationResult: OptimizationResult | null
  kmlGeojson?: any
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

    // Adiciona o relevo 3D (Terreno topográfico gratuito via AWS OpenData Terrarium)
    map.addSource('terrainSource', {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      tileSize: 256
    })
    map.setTerrain({ source: 'terrainSource', exaggeration: 1.5 })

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

    // Adiciona o ícone de seta para a direção da rota
    const arrowImg = new Image();
    arrowImg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M6 3l8 7-8 7" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>');
    arrowImg.onload = () => {
      if (map && !map.hasImage('route-arrow')) {
        map.addImage('route-arrow', arrowImg);
      }
    };

    // Camada de símbolos que desenha a seta ao longo da linha
    map.addLayer({
      id: 'route-arrows',
      type: 'symbol',
      source: 'route',
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 80, // Espaçamento entre as setas
        'icon-image': 'route-arrow',
        'icon-size': 0.8,
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true
      }
    })

    // Adiciona source e layer pro KML
    map.addSource('kml-source', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: []
      }
    })

    map.addLayer({
      id: 'kml-layer',
      type: 'fill',
      source: 'kml-source',
      paint: {
        'fill-color': '#3b82f6',
        'fill-opacity': 0.2,
        'fill-outline-color': '#2563eb'
      }
    }, 'route-line') // Insere o KML abaixo da linha da rota

    renderPoints()
    renderRoute()
    renderKML()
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

const renderKML = () => {
  if (!map || !map.getSource('kml-source')) return

  const source = map.getSource('kml-source') as maplibregl.GeoJSONSource
  
  if (props.kmlGeojson) {
    source.setData(props.kmlGeojson)
    
    // Centralizar no KML
    try {
      // bbox simples apenas para tentar centralizar se houver features
      const features = props.kmlGeojson.features;
      if (features && features.length > 0) {
        const bounds = new maplibregl.LngLatBounds();
        features.forEach((f: any) => {
          if (f.geometry && f.geometry.type === 'Polygon') {
            f.geometry.coordinates[0].forEach((coord: number[]) => {
              if (coord && coord[0] !== undefined && coord[1] !== undefined) {
                bounds.extend([coord[0], coord[1]])
              }
            })
          }
        })
        if (!bounds.isEmpty()) {
          map.fitBounds(bounds, { padding: 40 })
        }
      }
    } catch(e) {
      console.warn("Nao foi possivel calcular bounds do KML", e)
    }
  } else {
    source.setData({
      type: 'FeatureCollection',
      features: []
    })
  }
}

onMounted(() => {
  initMap()
})

onUnmounted(() => {
  stopSimulation()
  if (map) {
    map.remove()
  }
})

// Simulação 3D
const isSimulating = ref(false)
let animationFrameId: number

const startSimulation = () => {
  try {
    if (!map) {
      alert("O mapa ainda não foi carregado completamente.");
      return;
    }
    if (!props.optimizationResult?.geometry) {
      alert("A geometria da rota não está disponível. O OSRM pode ter falhado ao gerar o traçado exato das ruas. Tente adicionar pontos diferentes.");
      return;
    }
    const geojson = props.optimizationResult.geometry as any

    if (geojson.type !== 'LineString') {
      alert("O formato da rota retornado não é suportado para simulação 3D.");
      return;
    }

    const routeLine = lineString(geojson.coordinates)
    const routeLength = length(routeLine, { units: 'kilometers' })

    isSimulating.value = true
    let currentDistance = 0
    
    if (!map.getSource('truck-source')) {
    map.addSource('truck-source', {
      type: 'geojson',
      data: turfPoint(geojson.coordinates[0])
    })
    
    map.addLayer({
      id: 'truck-layer',
      type: 'circle',
      source: 'truck-source',
      paint: {
        'circle-radius': 8,
        'circle-color': '#f59e0b',
        'circle-stroke-width': 3,
        'circle-stroke-color': '#ffffff'
      }
    })
  }

  const speedKmh = 120 // Velocidade mais realista
  let lastTime = performance.now()

  const animate = (time: number) => {
    try {
      if (!isSimulating.value || !map) return

      const delta = (time - lastTime) / 1000
      lastTime = time

      currentDistance += (speedKmh / 3600) * delta

      if (currentDistance >= routeLength) {
        stopSimulation()
        return
      }

      const currentPosition = along(routeLine, currentDistance, { units: 'kilometers' })
      const nextDistance = Math.min(currentDistance + 0.02, routeLength)
      const nextPosition = along(routeLine, nextDistance, { units: 'kilometers' })
      
      const source = map.getSource('truck-source') as maplibregl.GeoJSONSource
      if (source) {
        source.setData(currentPosition)
      }

      const rotation = bearing(currentPosition, nextPosition)
      const coords = currentPosition.geometry.coordinates as [number, number]

      map.jumpTo({
        center: coords,
        bearing: rotation,
        pitch: 65,
        zoom: 17
      })

      animationFrameId = requestAnimationFrame(animate)
    } catch (err: any) {
      console.error("Erro no loop de animação:", err);
      stopSimulation();
    }
  }

  animationFrameId = requestAnimationFrame(animate)
  } catch(e: any) {
    console.error("Erro ao iniciar simulação:", e);
    alert("Falha na simulação: " + e.message);
    isSimulating.value = false;
  }
}

const stopSimulation = () => {
  isSimulating.value = false
  if (animationFrameId) cancelAnimationFrame(animationFrameId)
  
  if (map) {
    if (map.getLayer('truck-layer')) map.removeLayer('truck-layer')
    if (map.getSource('truck-source')) map.removeSource('truck-source')
    
    // Reseta a câmera
    renderPoints()
  }
}

// Watchers
watch(() => props.points, () => {
  renderPoints()
}, { deep: true })

watch(() => props.optimizationResult, () => {
  renderRoute()
}, { deep: true })

watch(() => props.kmlGeojson, () => {
  renderKML()
}, { deep: true })

watch(isDark, (dark) => {
  if (map) {
    map.setStyle(dark ? darkStyle : lightStyle)
    // Recarregar os prédios 3d após mudar estilo
    setTimeout(() => {
      renderPoints()
      renderRoute()
      renderKML()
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

    <!-- Botões Flutuantes -->
    <div v-if="optimizationResult" class="absolute bottom-6 right-6 flex flex-col gap-2 z-[500]">
      <button 
        v-if="!isSimulating"
        @click="startSimulation"
        class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-full shadow-xl transition-transform hover:scale-105 active:scale-95 flex items-center gap-2"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
        Simular 3D
      </button>
      <button 
        v-else
        @click="stopSimulation"
        class="bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-6 rounded-full shadow-xl transition-transform hover:scale-105 active:scale-95 flex items-center gap-2"
      >
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z"></path></svg>
        Parar
      </button>
    </div>
  </div>
</template>

<style>
/* Corrige o cursor no mapa */
.maplibregl-canvas-container.maplibregl-interactive {
  cursor: crosshair;
}
</style>
