<script setup lang="ts">
import { computed } from 'vue'
import { Bar } from 'vue-chartjs'
import { Chart as ChartJS, Title, Tooltip, Legend, BarElement, CategoryScale, LinearScale } from 'chart.js'
import type { OptimizationResult, CollectionPoint } from '../types'
import { useTheme } from '../composables/useTheme'

ChartJS.register(Title, Tooltip, Legend, BarElement, CategoryScale, LinearScale)

const props = defineProps<{
  points: CollectionPoint[]
  result: OptimizationResult | null
}>()

const { isDark } = useTheme()

// Calcula a distância da rota sequencial (antes da otimização)
const unoptimizedDistance = computed(() => {
  if (props.points.length < 2) return 0
  
  let dist = 0
  const R = 6371
  for (let i = 0; i < props.points.length - 1; i++) {
    const p1 = props.points[i]
    const p2 = props.points[i+1]
    if (!p1 || !p2) continue
    const dLat = (p2.lat - p1.lat) * (Math.PI / 180)
    const dLng = (p2.lng - p1.lng) * (Math.PI / 180)
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(p1.lat * (Math.PI / 180)) * Math.cos(p2.lat * (Math.PI / 180)) * 
              Math.sin(dLng / 2) * Math.sin(dLng / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    dist += R * c
  }
  // Retorna ao início
  const firstP = props.points[0]
  const lastP = props.points[props.points.length - 1]
  if (firstP && lastP) {
    const dLat = (firstP.lat - lastP.lat) * (Math.PI / 180)
    const dLng = (firstP.lng - lastP.lng) * (Math.PI / 180)
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lastP.lat * (Math.PI / 180)) * Math.cos(firstP.lat * (Math.PI / 180)) * 
              Math.sin(dLng / 2) * Math.sin(dLng / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    dist += R * c
  }
  
  return dist
})

const optimizedDistance = computed(() => {
  return props.result ? props.result.totalDistance : 0
})

const chartData = computed(() => {
  return {
    labels: ['Antes da Otimização', 'Após Otimização'],
    datasets: [
      {
        label: 'Distância Total (km)',
        data: [
          Number(unoptimizedDistance.value.toFixed(2)), 
          Number(optimizedDistance.value.toFixed(2))
        ],
        backgroundColor: [
          isDark.value ? '#475569' : '#94a3b8', // slate-600 / slate-400
          '#10b981' // emerald-500
        ],
        borderRadius: 6,
      }
    ]
  }
})

const chartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      callbacks: {
        label: (context: any) => `${context.raw} km`
      }
    }
  },
  scales: {
    y: {
      beginAtZero: true,
      grid: {
        color: isDark.value ? '#334155' : '#e2e8f0'
      },
      ticks: { color: isDark.value ? '#94a3b8' : '#64748b' }
    },
    x: {
      grid: { display: false },
      ticks: { color: isDark.value ? '#94a3b8' : '#64748b' }
    }
  }
}))
</script>

<template>
  <div class="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm h-64 flex flex-col">
    <h3 class="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-4 flex items-center justify-between">
      <span>Comparativo de Eficiência</span>
      <span v-if="result" class="text-emerald-500 text-xs px-2 py-1 bg-emerald-100 dark:bg-emerald-900/30 rounded-full">
        -{{ (((unoptimizedDistance - optimizedDistance) / unoptimizedDistance) * 100).toFixed(1) }}% de distância
      </span>
    </h3>
    <div class="flex-1 relative min-h-[150px]">
      <Bar v-if="points.length > 0" :data="chartData" :options="chartOptions" />
      <div v-else class="absolute inset-0 flex items-center justify-center">
        <p class="text-slate-400 dark:text-slate-500 text-sm">Gere os pontos para visualizar o gráfico</p>
      </div>
    </div>
  </div>
</template>
