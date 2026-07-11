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
  (e: 'simulationProgress', progress: Record<number, number>): void
}>()

const mapContainer = ref<HTMLElement | null>(null)
let map: maplibregl.Map | null = null
const markers: maplibregl.Marker[] = []
const { isDark } = useTheme()

const lightStyle = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json'
const darkStyle = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'

const initMap = () => {
  if (!mapContainer.value) return

  map = new maplibregl.Map({
    container: mapContainer.value,
    style: isDark.value ? darkStyle : lightStyle,
    center: [-42.8016, -5.0892], // Teresina - PI
    zoom: 14,
    pitch: 60,
    bearing: -20
  })

  map.on('load', () => {
    if (!map) return

    map.addSource('terrainSource', {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      tileSize: 256
    })
    map.setTerrain({ source: 'terrainSource', exaggeration: 1.5 })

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
        'source': 'carto',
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

    const arrowImg = new Image();
    arrowImg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M6 3l8 7-8 7" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>');
    arrowImg.onload = () => {
      if (map && !map.hasImage('route-arrow')) {
        map.addImage('route-arrow', arrowImg);
      }
    };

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
    }, '3d-buildings') 

    renderPoints()
    renderRoute()
    renderKML()
  })

  map.on('click', (e) => {
    emit('mapClick', e.lngLat.lat, e.lngLat.lng)
  })
}

const renderPoints = () => {
  if (!map) return

  markers.forEach(m => m.remove())
  markers.length = 0

  if (props.points.length === 0) return

  const bounds = new maplibregl.LngLatBounds()

  props.points.forEach((point, index) => {
    const isDepot = index === 0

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

let activeRouteLayers: string[] = []

const clearRoutes = () => {
  if (!map) return;
  activeRouteLayers.forEach(id => {
    if (map!.getLayer(id)) map!.removeLayer(id);
  });
  activeRouteLayers = [];
  for (let i = 0; i < 20; i++) {
    if (map.getSource(`route-${i}`)) map.removeSource(`route-${i}`);
  }
}

const renderRoute = () => {
  if (!map) return
  
  clearRoutes();

  if (!props.optimizationResult || !props.optimizationResult.routes) {
    return
  }

  props.optimizationResult.routes.forEach((routeObj, i) => {
    const sourceId = `route-${i}`;
    let geometry = routeObj.geometry;
    
    if (!geometry) {
      geometry = {
        type: 'LineString',
        coordinates: routeObj.route.map(p => [p.lng, p.lat])
      }
    }

    map!.addSource(sourceId, {
      type: 'geojson',
      lineMetrics: true,
      data: {
        type: 'Feature',
        properties: {},
        geometry
      }
    });

    const lineLayerId = `route-line-${i}`;
    const arrowLayerId = `route-arrows-${i}`;

    map!.addLayer({
      id: lineLayerId,
      type: 'line',
      source: sourceId,
      layout: {
        'line-join': 'round',
        'line-cap': 'round'
      },
      paint: {
        'line-width': 6,
        'line-color': routeObj.color
      }
    });

    map!.addLayer({
      id: arrowLayerId,
      type: 'symbol',
      source: sourceId,
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 80,
        'icon-image': 'route-arrow',
        'icon-size': 0.8,
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true
      }
    });

    activeRouteLayers.push(lineLayerId, arrowLayerId);
  });
}

const renderKML = () => {
  if (!map || !map.getSource('kml-source')) return

  const source = map.getSource('kml-source') as maplibregl.GeoJSONSource
  
  if (props.kmlGeojson) {
    source.setData(props.kmlGeojson)
    
    try {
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
let activeTruckLayers: string[] = []

const startSimulation = () => {
  try {
    if (!map) {
      alert("O mapa ainda não foi carregado completamente.");
      return;
    }
    if (!props.optimizationResult?.routes || props.optimizationResult.routes.length === 0) {
      alert("As rotas não estão prontas.");
      return;
    }

    isSimulating.value = true
    let lastTime = performance.now()
    const speedKmh = 120 

    // Prepara dados de simulação para cada caminhão
    const truckSimulations = props.optimizationResult.routes.map((routeObj, i) => {
      let geojson = routeObj.geometry;
      if (!geojson || geojson.type !== 'LineString') {
        geojson = {
          type: 'LineString',
          coordinates: routeObj.route.map(p => [p.lng, p.lat])
        }
      }

      const rLine = lineString(geojson.coordinates);
      const rLength = length(rLine, { units: 'kilometers' });
      
      const truckSourceId = `truck-source-${i}`;
      const truckLayerId = `truck-layer-${i}`;

      if (!map!.getSource(truckSourceId)) {
        map!.addSource(truckSourceId, {
          type: 'geojson',
          data: turfPoint(geojson.coordinates[0])
        })
        
        map!.addLayer({
          id: truckLayerId,
          type: 'circle',
          source: truckSourceId,
          paint: {
            'circle-radius': 8,
            'circle-color': routeObj.color,
            'circle-stroke-width': 3,
            'circle-stroke-color': '#ffffff'
          }
        })
        activeTruckLayers.push(truckLayerId);
      }

      return {
        line: rLine,
        totalLength: rLength,
        currentDistance: 0,
        sourceId: truckSourceId,
        finished: false
      };
    });

    const isSingleTruck = truckSimulations.length === 1;

    const animate = (time: number) => {
      try {
        if (!isSimulating.value || !map) return

        const delta = (time - lastTime) / 1000
        lastTime = time
        const distanceDelta = (speedKmh / 3600) * delta;

        let allFinished = true;
        const currentProgress: Record<number, number> = {};

        truckSimulations.forEach((truck, index) => {
          if (truck.finished) {
            currentProgress[index + 1] = truck.totalLength;
            return;
          }
          
          truck.currentDistance += distanceDelta;
          currentProgress[index + 1] = truck.currentDistance;
          
          if (truck.currentDistance >= truck.totalLength) {
            truck.finished = true;
            return;
          }
          
          allFinished = false;

          const currentPosition = along(truck.line, truck.currentDistance, { units: 'kilometers' })
          const nextDistance = Math.min(truck.currentDistance + 0.02, truck.totalLength)
          const nextPosition = along(truck.line, nextDistance, { units: 'kilometers' })
          
          const source = map!.getSource(truck.sourceId) as maplibregl.GeoJSONSource
          if (source) {
            source.setData(currentPosition)
          }

          // Se for só 1 caminhão, faz a câmera seguir
          if (isSingleTruck) {
            const rotation = bearing(currentPosition, nextPosition)
            const coords = currentPosition.geometry.coordinates as [number, number]

            map!.jumpTo({
              center: coords,
              bearing: rotation,
              pitch: 65,
              zoom: 17
            })
          }
        });

        emit('simulationProgress', currentProgress);

        if (allFinished) {
          stopSimulation()
          return
        }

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
    activeTruckLayers.forEach(id => {
      if (map!.getLayer(id)) map!.removeLayer(id);
    });
    activeTruckLayers = [];
    
    for (let i = 0; i < 20; i++) {
      if (map!.getSource(`truck-source-${i}`)) map!.removeSource(`truck-source-${i}`);
    }
    
    renderPoints()
  }
}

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
    setTimeout(() => {
      renderPoints()
      renderRoute()
      renderKML()
    }, 500) 
  }
})
</script>

<template>
  <div class="relative w-full h-full rounded-xl overflow-hidden shadow-sm border border-slate-200 dark:border-slate-800 z-0">
    <div ref="mapContainer" class="w-full h-full"></div>
    <div v-if="points.length === 0" class="absolute inset-0 flex items-center justify-center bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur-sm pointer-events-none z-[400]">
      <p class="text-slate-500 dark:text-slate-400 font-medium px-4 py-2 bg-white dark:bg-slate-800 rounded-lg shadow-lg">Clique em qualquer lugar do mapa para adicionar o depósito inicial.</p>
    </div>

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
.maplibregl-canvas-container.maplibregl-interactive {
  cursor: crosshair;
}
</style>
