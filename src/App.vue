<script setup lang="ts">
import { Play, Shuffle, Truck, Moon, Sun, AlertCircle } from '@lucide/vue'
import { useRouteOptimizer } from './composables/useRouteOptimizer'
import { useTheme } from './composables/useTheme'
import MapViewer from './components/MapViewer.vue'
import KpiCards from './components/KpiCards.vue'
import EfficiencyChart from './components/EfficiencyChart.vue'

const { 
  points, 
  isOptimizing, 
  optimizationResult, 
  error, 
  generateRandomPoints, 
  optimizeRoute 
} = useRouteOptimizer()

const { isDark, toggleTheme } = useTheme()
</script>

<template>
  <div class="h-screen w-screen flex flex-col md:flex-row bg-slate-50 dark:bg-slate-900 transition-colors duration-300">
    
    <!-- Sidebar -->
    <aside class="w-full md:w-80 h-auto md:h-full bg-white dark:bg-slate-800 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-700 p-6 flex flex-col flex-shrink-0 z-10 shadow-sm relative">
      
      <!-- Theme Toggle -->
      <button 
        @click="toggleTheme" 
        class="absolute top-6 right-6 p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors"
        title="Alternar Tema"
      >
        <Sun v-if="isDark" class="w-5 h-5" />
        <Moon v-else class="w-5 h-5" />
      </button>

      <!-- Logo & Title -->
      <div class="flex items-center gap-3 mb-8">
        <div class="p-2 bg-emerald-500 rounded-lg text-white">
          <Truck class="w-6 h-6" />
        </div>
        <div>
          <h1 class="text-lg font-bold text-slate-800 dark:text-slate-100 leading-tight">EcoRoutes</h1>
          <p class="text-xs text-slate-500 dark:text-slate-400">Otimização de Coleta</p>
        </div>
      </div>

      <div class="flex-1 space-y-6">
        <div>
          <h2 class="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2 uppercase tracking-wider">Controles</h2>
          
          <button 
            @click="() => generateRandomPoints(15)"
            :disabled="isOptimizing"
            class="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed mb-3"
          >
            <Shuffle class="w-4 h-4" />
            Gerar Pontos (15)
          </button>

          <button 
            @click="optimizeRoute"
            :disabled="isOptimizing || points.length < 2"
            class="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium transition-all shadow-sm shadow-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
          >
            <Play v-if="!isOptimizing" class="w-4 h-4" />
            <span v-if="isOptimizing" class="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin"></span>
            {{ isOptimizing ? 'Processando...' : 'Otimizar Rota (TSP)' }}
          </button>
        </div>

        <div v-if="error" class="p-3 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-sm rounded-lg flex items-start gap-2 border border-red-200 dark:border-red-800">
          <AlertCircle class="w-4 h-4 mt-0.5 flex-shrink-0" />
          <p>{{ error }}</p>
        </div>

        <div>
          <h2 class="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2 uppercase tracking-wider">Sobre</h2>
          <p class="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Este painel utiliza a heurística do <strong>Vizinho Mais Próximo</strong> executada em um <em>Web Worker</em> para resolver o Problema do Caixeiro Viajante (TSP) sem bloquear a interface de usuário.
          </p>
        </div>
      </div>
    </aside>

    <!-- Main Content -->
    <main class="flex-1 flex flex-col p-4 md:p-6 h-full overflow-hidden gap-4">
      <KpiCards 
        :is-optimizing="isOptimizing"
        :result="optimizationResult"
      />
      
      <div class="flex-1 min-h-0 flex flex-col lg:flex-row gap-4">
        <!-- Mapa (Expande para preencher o espaço) -->
        <div class="flex-1 min-h-[300px] lg:min-h-0">
          <MapViewer 
            :points="points" 
            :optimization-result="optimizationResult" 
          />
        </div>
        
        <!-- Gráfico (Fixo em telas grandes, flexível em pequenas) -->
        <div class="w-full lg:w-80 flex-shrink-0">
          <EfficiencyChart 
            :points="points"
            :result="optimizationResult"
          />
        </div>
      </div>
    </main>

  </div>
</template>
