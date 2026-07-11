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
  <div v-if="result && result.routes.length > 0" class="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col h-[400px]">
    
    <div class="p-4 border-b border-slate-200 dark:border-slate-700 flex flex-col gap-3">
      <div class="flex items-center gap-2">
        <Navigation class="w-5 h-5 text-indigo-500" />
        <h3 class="text-sm font-semibold text-slate-700 dark:text-slate-300">Navegação Passo a Passo</h3>
      </div>
      
      <!-- Tabs de Veículos -->
      <div v-if="result.routes.length > 1" class="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
        <button
          v-for="route in result.routes"
          :key="route.id"
          @click="activeTab = route.id"
          :class="[
            'px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors border',
            activeTab === route.id
              ? 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-900/40 dark:border-indigo-800 dark:text-indigo-300'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-700'
          ]"
        >
          <div class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: route.color }"></span>
            Veículo {{ route.id }}
          </div>
        </button>
      </div>
    </div>

    <!-- Lista de Instruções -->
    <div ref="stepsContainer" class="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar bg-slate-50/50 dark:bg-slate-900/20">
      <template v-if="activeRoute?.steps && activeRoute.steps.length > 0">
        <div 
          v-for="(step, index) in activeRoute.steps" 
          :key="index"
          :class="[
            'p-3 rounded-lg flex items-start gap-3 transition-colors border',
            index === activeStepIndex
              ? 'bg-indigo-100 border-indigo-300 dark:bg-indigo-900/50 dark:border-indigo-700 shadow-sm'
              : index < activeStepIndex 
                ? 'bg-slate-100 border-transparent opacity-60 dark:bg-slate-800' // Passos anteriores (concluídos)
                : 'bg-white border-transparent dark:bg-slate-800' // Passos futuros
          ]"
        >
          <div :class="[
            'p-2 rounded-full mt-0.5',
            index === activeStepIndex 
              ? 'bg-indigo-500 text-white' 
              : 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400'
          ]">
            <component :is="getManeuverIcon(step.maneuver)" class="w-4 h-4" />
          </div>
          
          <div class="flex-1">
            <p :class="[
              'text-sm font-medium',
              index === activeStepIndex ? 'text-indigo-900 dark:text-indigo-100' : 'text-slate-700 dark:text-slate-300'
            ]">
              {{ step.instruction }}
            </p>
            <p v-if="step.distance > 0" :class="[
              'text-xs mt-1',
              index === activeStepIndex ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400'
            ]">
              {{ formatDistance(step.distance) }}
            </p>
          </div>
        </div>
      </template>
      <div v-else class="h-full flex flex-col items-center justify-center p-4 text-center">
        <MapPin class="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
        <p class="text-sm text-slate-500 dark:text-slate-400">Instruções de navegação indisponíveis para esta rota.</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  height: 4px;
  width: 6px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: #cbd5e1;
  border-radius: 20px;
}
.dark .custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: #475569;
}
</style>
