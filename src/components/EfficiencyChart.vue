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
          '#EF4444', // Red (unoptimized)
          '#A3E635' // Acid Green (optimized)
        ],
        borderRadius: 0,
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
        color: '#1E293B'
      },
      ticks: { color: '#64748B', font: { family: 'monospace' } }
    },
    x: {
      grid: { display: false },
      ticks: { color: '#64748B', font: { family: 'monospace' } }
    }
  }
}))
</script>

<template>
  <div class="bg-[#1E293B]/95 backdrop-blur-md p-4 border border-[#334155] shadow-2xl h-56 flex flex-col pointer-events-auto rounded-none w-full">
    <h3 class="text-xs font-bold text-slate-500 uppercase tracking-widest font-mono mb-4 flex items-center justify-between">
      <span>Comparativo</span>
      <span v-if="result" class="text-[#A3E635] text-xs px-2 py-1 border border-[#A3E635] bg-[#A3E635]/10">
        -{{ (((unoptimizedDistance - optimizedDistance) / unoptimizedDistance) * 100).toFixed(1) }}% KM
      </span>
    </h3>
    <div class="flex-1 relative min-h-[120px]">
      <Bar v-if="points.length > 0" :data="chartData" :options="chartOptions" />
      <div v-else class="absolute inset-0 flex items-center justify-center">
        <p class="text-slate-500 text-xs font-mono uppercase tracking-widest">Sem dados</p>
      </div>
    </div>
  </div>
</template>
