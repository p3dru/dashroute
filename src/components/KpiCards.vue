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
  <div class="flex flex-col gap-3 pointer-events-auto">
    <!-- Card Status -->
    <div class="bg-[#1E293B]/95 backdrop-blur-md border border-[#334155] p-4 flex items-center justify-between gap-4 shadow-2xl rounded-none w-full">
      <div>
        <p class="text-sm font-bold text-slate-500 font-mono tracking-widest uppercase mb-1">Status Op</p>
        <p class="text-base font-bold font-mono" :class="isOptimizing ? 'text-[#F97316] animate-pulse' : result ? 'text-[#A3E635]' : 'text-slate-400'">
          {{ statusText }}
        </p>
      </div>
      <div class="border border-[#334155] p-2 bg-[#0F172A]">
        <Loader2 v-if="isOptimizing" class="w-5 h-5 text-[#F97316] animate-spin" />
        <CheckCircle v-else-if="result" class="w-5 h-5 text-[#A3E635]" />
        <Route v-else class="w-5 h-5 text-slate-500" />
      </div>
    </div>

    <!-- Card Distância -->
    <div class="bg-[#1E293B]/95 backdrop-blur-md border border-[#334155] p-4 flex items-center justify-between gap-4 shadow-2xl rounded-none w-full">
      <div>
        <p class="text-sm font-bold text-slate-500 font-mono tracking-widest uppercase mb-1">Distância Tot</p>
        <p class="text-4xl font-black font-mono text-white">{{ distance }} <span class="text-base text-slate-500">KM</span></p>
      </div>
      <div class="border border-[#334155] p-2 bg-[#0F172A]">
        <MapPin class="w-5 h-5 text-[#A3E635]" />
      </div>
    </div>

    <!-- Card Tempo -->
    <div class="bg-[#1E293B]/95 backdrop-blur-md border border-[#334155] p-4 flex items-center justify-between gap-4 shadow-2xl rounded-none w-full">
      <div>
        <p class="text-sm font-bold text-slate-500 font-mono tracking-widest uppercase mb-1">Tempo Est</p>
        <p class="text-4xl font-black font-mono text-white">{{ time }} <span class="text-base text-slate-500">MIN</span></p>
      </div>
      <div class="border border-[#334155] p-2 bg-[#0F172A]">
        <Clock class="w-5 h-5 text-[#F97316]" />
      </div>
    </div>
  </div>
</template>
