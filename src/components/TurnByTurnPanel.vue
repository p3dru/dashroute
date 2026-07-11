<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { Navigation, ArrowRight, ArrowLeft, ArrowUp, Flag, MapPin, CornerUpRight, CornerUpLeft } from '@lucide/vue'
import type { OptimizationResult, RouteStep } from '../types'
import { useTheme } from '../composables/useTheme'

const props = defineProps<{
  result: OptimizationResult | null
  simulationProgress: Record<number, number> // { vehicleId: distanceKm }
}>()

const activeTab = ref(1)

// Reseta a tab ativa se o resultado mudar
watch(() => props.result, (newResult) => {
  if (newResult && newResult.routes && newResult.routes.length > 0 && newResult.routes[0]) {
    activeTab.value = newResult.routes[0].id
  }
})

const activeRoute = computed(() => {
  if (!props.result) return null
  return props.result.routes.find(r => r.id === activeTab.value) || props.result.routes[0]
})

const currentDistance = computed(() => {
  if (!activeRoute.value) return 0
  return props.simulationProgress[activeRoute.value.id] || 0
})

const activeStepIndex = computed(() => {
  if (!activeRoute.value || !activeRoute.value.steps) return -1
  const dist = currentDistance.value
  const steps = activeRoute.value.steps
  
  // Find the last step that has distanceTraveled <= currentDistance
  let activeIdx = 0
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (step && step.distanceTraveled <= dist) {
      activeIdx = i
    } else {
      break
    }
  }
  return activeIdx
})

const getManeuverIcon = (maneuver: string) => {
  const m = maneuver.toLowerCase()
  if (m.includes('right')) return CornerUpRight
  if (m.includes('left')) return CornerUpLeft
  if (m.includes('arrive')) return Flag
  if (m.includes('depart')) return MapPin
  return ArrowUp
}

// Auto-scroll para o passo ativo
const stepsContainer = ref<HTMLElement | null>(null)
watch(activeStepIndex, (newIdx) => {
  if (newIdx >= 0 && stepsContainer.value) {
    const activeEl = stepsContainer.value.children[newIdx] as HTMLElement
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }
})

const formatDistance = (meters: number) => {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1)} km`
}
</script>

<template>
  <div v-if="result && result.routes.length > 0" class="bg-[#1E293B]/95 backdrop-blur-md border border-[#334155] shadow-2xl overflow-hidden flex flex-col h-[400px] pointer-events-auto rounded-none">
    
    <div class="p-3 border-b border-[#334155] flex flex-col gap-3 bg-[#1E293B]">
      <div class="flex items-center gap-2">
        <Navigation class="w-5 h-5 text-[#F97316]" />
        <h3 class="text-sm font-bold text-slate-300 uppercase tracking-widest font-mono">Navegação Turn-by-Turn</h3>
      </div>
      
      <!-- Tabs de Veículos -->
      <div v-if="result.routes.length > 1" class="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
        <button
          v-for="route in result.routes"
          :key="route.id"
          @click="activeTab = route.id"
          :class="[
            'px-4 py-2 rounded-none text-sm font-bold font-mono tracking-widest uppercase transition-colors border',
            activeTab === route.id
              ? 'bg-[#A3E635]/10 border-[#A3E635] text-[#A3E635]'
              : 'bg-[#0F172A] border-[#334155] text-slate-500 hover:text-slate-300'
          ]"
        >
          <div class="flex items-center gap-2">
            <span class="w-3 h-3" :style="{ backgroundColor: route.color }"></span>
            V-{{ route.id }}
          </div>
        </button>
      </div>
    </div>

    <!-- Lista de Instruções -->
    <div ref="stepsContainer" class="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar bg-[#0F172A]">
      <template v-if="activeRoute?.steps && activeRoute.steps.length > 0">
        <div 
          v-for="(step, index) in activeRoute.steps" 
          :key="index"
          :class="[
            'p-3 rounded-none flex items-start gap-3 transition-colors border',
            index === activeStepIndex
              ? 'bg-[#F97316]/10 border-[#F97316] shadow-[0_0_10px_rgba(249,115,22,0.1)]'
              : index < activeStepIndex 
                ? 'bg-[#1E293B] border-transparent opacity-50' // Passos anteriores (concluídos)
                : 'bg-[#0F172A] border-[#334155]/50' // Passos futuros
          ]"
        >
          <div :class="[
            'p-2 border mt-0.5',
            index === activeStepIndex 
              ? 'border-[#F97316] text-[#F97316] bg-[#0F172A]' 
              : 'border-[#334155] text-slate-500 bg-[#1E293B]'
          ]">
            <component :is="getManeuverIcon(step.maneuver)" class="w-4 h-4" />
          </div>
          
          <div class="flex-1 flex flex-col">
            <span :class="[
              'text-base font-bold font-mono tracking-wide leading-tight uppercase',
              index === activeStepIndex ? 'text-white' : 'text-slate-400'
            ]">
              {{ step.instruction }}
            </span>
            <span v-if="step.distance > 0" :class="[
              'text-sm font-bold font-mono mt-0.5',
              index === activeStepIndex ? 'text-[#F97316]' : 'text-slate-500'
            ]">
              {{ formatDistance(step.distance) }}
            </span>
          </div>
        </div>
      </template>
      <div v-else class="h-full flex flex-col items-center justify-center p-4 text-center">
        <MapPin class="w-8 h-8 text-[#334155] mb-2" />
        <p class="text-xs font-mono text-slate-500 uppercase tracking-widest">Sem dados de rota</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  height: 2px;
  width: 2px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: #334155;
  border-radius: 0;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background-color: #475569;
}
</style>
