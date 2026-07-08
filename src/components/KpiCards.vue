<script setup lang="ts">
import { computed } from 'vue'
import { MapPin, Clock, Route, CheckCircle, Loader2 } from '@lucide/vue'
import type { OptimizationResult } from '../types'

const props = defineProps<{
  isOptimizing: boolean
  result: OptimizationResult | null
}>()

const statusText = computed(() => {
  if (props.isOptimizing) return 'Otimizando Rotas...'
  if (props.result) return 'Rotas Otimizadas'
  return 'Aguardando Geração'
})

const distance = computed(() => {
  if (!props.result) return '--'
  return props.result.totalDistance.toFixed(2)
})

const time = computed(() => {
  if (!props.result) return '--'
  return Math.round(props.result.estimatedTime)
})
</script>

<template>
  <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
    <!-- Card Status -->
    <div class="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
      <div :class="[
        'p-3 rounded-lg flex items-center justify-center',
        isOptimizing ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400' :
        result ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' :
        'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400'
      ]">
        <Loader2 v-if="isOptimizing" class="w-6 h-6 animate-spin" />
        <CheckCircle v-else-if="result" class="w-6 h-6" />
        <Route v-else class="w-6 h-6" />
      </div>
      <div>
        <p class="text-sm text-slate-500 dark:text-slate-400 font-medium">Status da Operação</p>
        <p class="text-lg font-bold text-slate-800 dark:text-slate-100">{{ statusText }}</p>
      </div>
    </div>

    <!-- Card Distância -->
    <div class="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
      <div class="p-3 rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 flex items-center justify-center">
        <MapPin class="w-6 h-6" />
      </div>
      <div>
        <p class="text-sm text-slate-500 dark:text-slate-400 font-medium">Distância Total</p>
        <p class="text-lg font-bold text-slate-800 dark:text-slate-100">{{ distance }} <span class="text-sm font-normal text-slate-500 dark:text-slate-400">km</span></p>
      </div>
    </div>

    <!-- Card Tempo -->
    <div class="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
      <div class="p-3 rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400 flex items-center justify-center">
        <Clock class="w-6 h-6" />
      </div>
      <div>
        <p class="text-sm text-slate-500 dark:text-slate-400 font-medium">Tempo Estimado (Média 40km/h)</p>
        <p class="text-lg font-bold text-slate-800 dark:text-slate-100">{{ time }} <span class="text-sm font-normal text-slate-500 dark:text-slate-400">min</span></p>
      </div>
    </div>
  </div>
</template>
