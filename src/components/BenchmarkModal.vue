<script setup lang="ts">
import { Trophy, Clock, Route, X, Activity } from '@lucide/vue'
import type { BenchmarkResult } from '../types'
import { computed } from 'vue'

const props = defineProps<{
  show: boolean
  results: BenchmarkResult[]
}>()

const emit = defineEmits(['close'])

const sortedByDistance = computed(() => {
  return [...props.results].sort((a, b) => a.totalDistance - b.totalDistance)
})

const bestDistance = computed(() => sortedByDistance.value[0]?.totalDistance || 1)
const bestTime = computed(() => {
  const sortedByTime = [...props.results].sort((a, b) => a.executionTimeMs - b.executionTimeMs)
  return sortedByTime[0]?.executionTimeMs || 1
})
</script>

<template>
  <div v-if="show" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm transition-opacity">
    <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
      <!-- Header -->
      <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
        <div class="flex items-center gap-3">
          <div class="p-2 bg-indigo-500/10 text-indigo-500 rounded-lg">
            <Activity class="w-5 h-5" />
          </div>
          <div>
            <h2 class="text-lg font-bold text-slate-800 dark:text-slate-100">Benchmark de Algoritmos (TSP)</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400">Comparativo matemático em tempo real</p>
          </div>
        </div>
        <button @click="emit('close')" class="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors">
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Body -->
      <div class="p-6">
        <div v-if="results.length === 0" class="flex flex-col items-center justify-center py-12">
          <div class="w-10 h-10 border-4 border-indigo-200 border-t-indigo-500 rounded-full animate-spin mb-4"></div>
          <p class="text-sm font-medium text-slate-600 dark:text-slate-300">Rodando simulações na CPU...</p>
        </div>

        <div v-else class="space-y-4">
          <div v-for="(result, index) in sortedByDistance" :key="result.algorithmName" class="relative group">
            <div class="flex items-center gap-4 p-4 bg-slate-50 dark:bg-slate-700/30 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500/50 transition-colors">
              
              <!-- Posição -->
              <div class="flex-shrink-0 w-12 h-12 flex flex-col items-center justify-center rounded-lg font-bold"
                :class="[
                  index === 0 ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400' : 
                  index === 1 ? 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300' :
                  index === 2 ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' :
                  'bg-slate-100 text-slate-400 dark:bg-slate-800'
                ]">
                <Trophy v-if="index === 0" class="w-4 h-4 mb-0.5" />
                <span class="text-sm">{{ index + 1 }}º</span>
              </div>

              <!-- Nome -->
              <div class="flex-1 min-w-0">
                <h3 class="font-bold text-slate-800 dark:text-slate-200 truncate">{{ result.algorithmName }}</h3>
                
                <!-- Barras de Progresso Visual -->
                <div class="mt-2 space-y-1.5">
                  <!-- Distância Bar -->
                  <div class="flex items-center gap-2">
                    <Route class="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                    <div class="flex-1 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div class="h-full bg-emerald-500 rounded-full" :style="{ width: `${(bestDistance / result.totalDistance) * 100}%` }"></div>
                    </div>
                    <span class="text-xs font-mono font-medium text-slate-600 dark:text-slate-400 w-16 text-right">{{ result.totalDistance }} km</span>
                  </div>
                  
                  <!-- Tempo Bar -->
                  <div class="flex items-center gap-2">
                    <Clock class="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
                    <div class="flex-1 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div class="h-full bg-indigo-500 rounded-full" :style="{ width: `${(bestTime / result.executionTimeMs) * 100}%` }"></div>
                    </div>
                    <span class="text-xs font-mono font-medium text-slate-600 dark:text-slate-400 w-16 text-right">{{ result.executionTimeMs }} ms</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <!-- Footer -->
      <div class="px-6 py-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-700 text-center">
        <p class="text-xs text-slate-500 dark:text-slate-400">
          * A distância é o fator principal de ranqueamento. O tempo de execução mostra a "agressividade" do algoritmo no navegador.
        </p>
      </div>
    </div>
  </div>
</template>
