<script setup lang="ts">
import { ref } from 'vue'
import { Play, Shuffle, Truck, Moon, Sun, AlertCircle, Trash2, MapPin, Activity } from '@lucide/vue'
import { useRouteOptimizer } from './composables/useRouteOptimizer'
import { useTheme } from './composables/useTheme'
import { useKML } from './composables/useKML'
import MapViewer from './components/MapViewer.vue'
import KpiCards from './components/KpiCards.vue'
import EfficiencyChart from './components/EfficiencyChart.vue'
import SearchAddress from './components/SearchAddress.vue'
import BenchmarkModal from './components/BenchmarkModal.vue'
import TurnByTurnPanel from './components/TurnByTurnPanel.vue'

const { 
  points, 
  isOptimizing, 
  optimizationResult, 
  error,
  benchmarkResults,
  selectedAlgorithm,
  vehicleCount,
  generateRandomPoints, 
  optimizeRoute,
  addPoint,
  removePoint,
  clearPoints,
  reorderPoint
} = useRouteOptimizer()

const { isDark, toggleTheme } = useTheme()
const { kmlGeojson, kmlError, loadKML, clearKML } = useKML()

const showBenchmarkModal = ref(false)
const simulationProgress = ref<Record<number, number>>({})
const draggedIndex = ref<number | null>(null)

const handleDragStart = (e: DragEvent, index: number) => {
  if (index === 0) { e.preventDefault(); return; } // não arrasta depósito
  draggedIndex.value = index;
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
}

const handleDragOver = (e: DragEvent) => {
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
}

const handleDrop = (e: DragEvent, index: number) => {
  e.preventDefault();
  if (draggedIndex.value !== null) {
    reorderPoint(draggedIndex.value, index);
  }
  draggedIndex.value = null;
}

const runBenchmark = () => {
  if (points.value.length < 2) return;
  const previous = selectedAlgorithm.value;
  selectedAlgorithm.value = 'benchmark';
  optimizeRoute();
  showBenchmarkModal.value = true;
  
  // Reseta visualmente na mesma hora para não bugar a UI
  setTimeout(() => {
    selectedAlgorithm.value = previous;
  }, 100);
}

const handleMapClick = (lat: number, lng: number) => {
  if (isOptimizing.value) return;
  addPoint(lat, lng)
}

const handleFileChange = (e: Event) => {
  const target = e.target as HTMLInputElement;
  if (target.files && target.files[0]) {
    loadKML(target.files[0]);
  }
}
</script>

<template>
  <div class="h-screen w-screen flex flex-col md:flex-row bg-slate-50 dark:bg-slate-900 transition-colors duration-300">
    
    <!-- Sidebar -->
    <aside class="w-full md:w-[360px] h-auto md:h-full bg-white dark:bg-slate-800 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-700 p-6 flex flex-col flex-shrink-0 z-10 shadow-sm relative">
      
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
          <h1 class="text-lg font-bold text-slate-800 dark:text-slate-100 leading-tight">EcoRoutes 3D</h1>
          <p class="text-xs text-slate-500 dark:text-slate-400">Otimização de Coleta</p>
        </div>
      </div>

      <div class="flex-1 min-h-0 flex flex-col">
        <div class="mb-5">
          <SearchAddress @select-address="addPoint" />
        </div>

        <h2 class="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2 uppercase tracking-wider">Algoritmo</h2>
        <div class="mb-5">
          <select 
            v-model="selectedAlgorithm" 
            class="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-500 transition-colors cursor-pointer appearance-none mb-3"
          >
            <option value="nearest">Vizinho Mais Próximo (Rápido)</option>
            <option value="2opt">2-Opt Local Search (Recomendado)</option>
            <option value="annealing">Simulated Annealing (Avançado)</option>
            <option value="manual">Manual (Arraste os pontos)</option>
          </select>

          <h2 class="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2 uppercase tracking-wider">Número de Veículos</h2>
          <input 
            type="number" 
            v-model.number="vehicleCount" 
            min="1" 
            max="10"
            class="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-500 transition-colors"
          />
        </div>

        <h2 class="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2 uppercase tracking-wider">Ações</h2>
        
        <button 
          @click="runBenchmark"
          :disabled="isOptimizing || points.length < 2"
          class="w-full flex items-center justify-center gap-2 py-2 mb-4 px-3 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/20 dark:hover:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 text-sm rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed border border-indigo-200 dark:border-indigo-800/50"
        >
          <Activity class="w-4 h-4" />
          Benchmark de Algoritmos
        </button>
        
        <div class="grid grid-cols-2 gap-2 mb-4">
          <button 
            @click="() => generateRandomPoints(10)"
            :disabled="isOptimizing"
            class="flex items-center justify-center gap-2 py-2 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-sm rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Shuffle class="w-4 h-4" />
            Gerar Aleatório
          </button>

          <button 
            @click="clearPoints"
            :disabled="isOptimizing || points.length === 0"
            class="flex items-center justify-center gap-2 py-2 px-3 bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 text-sm rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Trash2 class="w-4 h-4" />
            Limpar
          </button>
        </div>

        <button 
          @click="optimizeRoute"
          :disabled="isOptimizing || points.length < 2"
          class="w-full flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium transition-all shadow-sm shadow-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none mb-6"
        >
          <Play v-if="!isOptimizing" class="w-5 h-5" />
          <span v-if="isOptimizing" class="w-5 h-5 rounded-full border-2 border-white/30 border-t-white animate-spin"></span>
          {{ isOptimizing ? 'Processando TSP...' : 'Otimizar Rota (TSP)' }}
        </button>

        <div class="mb-4">
          <div class="flex items-center justify-between mb-2">
            <h2 class="text-sm font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Zonas (KML)</h2>
            <button 
              v-if="kmlGeojson" 
              @click="clearKML"
              class="text-xs text-red-500 hover:text-red-600 transition-colors"
            >Remover</button>
          </div>
          <div class="relative">
            <input 
              type="file" 
              id="kml-upload" 
              accept=".kml" 
              @change="handleFileChange"
              class="hidden"
            />
            <label 
              for="kml-upload"
              class="flex items-center justify-center gap-2 w-full py-2 px-3 border border-dashed border-emerald-500/50 hover:bg-emerald-50 dark:hover:bg-emerald-900/10 text-emerald-600 dark:text-emerald-400 text-sm rounded-lg cursor-pointer transition-colors"
            >
              <span v-if="!kmlGeojson">Importar Arquivo .KML</span>
              <span v-else>Arquivo Carregado (Substituir)</span>
            </label>
          </div>
          <p v-if="kmlError" class="text-[10px] text-red-500 mt-1">{{ kmlError }}</p>
        </div>

        <div v-if="error" class="p-3 mb-6 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-sm rounded-lg flex items-start gap-2 border border-red-200 dark:border-red-800">
          <AlertCircle class="w-4 h-4 mt-0.5 flex-shrink-0" />
          <p>{{ error }}</p>
        </div>

        <!-- Lista de Pontos Gerenciável -->
        <div class="flex-1 min-h-0 flex flex-col">
          <div class="flex items-center justify-between mb-2">
            <h2 class="text-sm font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Pontos ({{ points.length }})</h2>
            <span class="text-[10px] text-slate-500 dark:text-slate-400">Salvo no navegador</span>
          </div>
          
          <div class="flex-1 overflow-y-auto pr-2 -mr-2 space-y-2 custom-scrollbar">
            <div v-if="points.length === 0" class="text-center py-8 px-4 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-lg">
              <MapPin class="w-8 h-8 mx-auto text-slate-400 mb-2" />
              <p class="text-sm text-slate-500 dark:text-slate-400">Clique no mapa para adicionar coordenadas.</p>
            </div>
            
            <div 
              v-for="(point, index) in points" 
              :key="point.id"
              :draggable="index !== 0"
              @dragstart="handleDragStart($event, index)"
              @dragover.prevent="handleDragOver"
              @dragenter.prevent
              @drop.prevent="handleDrop($event, index)"
              :class="[
                'flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-700/50 rounded-lg border group transition-all',
                index === 0 ? 'border-slate-100 dark:border-slate-700' : 'cursor-grab active:cursor-grabbing hover:border-slate-300 dark:hover:border-slate-500',
                draggedIndex === index ? 'opacity-50 border-emerald-500 dark:border-emerald-500 scale-95' : 'border-slate-100 dark:border-slate-700'
              ]"
            >
              <div class="flex items-center gap-3 overflow-hidden">
                <span class="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white" :class="index === 0 ? 'bg-red-500' : 'bg-blue-500'">
                  {{ index === 0 ? 'D' : index }}
                </span>
                <div class="truncate">
                  <p class="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{{ point.id }}</p>
                  <p class="text-[10px] text-slate-500 dark:text-slate-400 font-mono">{{ point.lat.toFixed(4) }}, {{ point.lng.toFixed(4) }}</p>
                </div>
              </div>
              
              <button 
                @click="removePoint(point.id)"
                :disabled="isOptimizing"
                class="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-md transition-colors disabled:opacity-50"
                title="Remover Ponto"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <!-- Painel Turn-By-Turn (Aparece somente quando houver rotas) -->
        <TurnByTurnPanel 
          class="mt-4"
          :result="optimizationResult"
          :simulationProgress="simulationProgress"
        />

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
        <div class="flex-1 min-h-[300px] lg:min-h-0 relative">
          <MapViewer 
            :points="points" 
            :optimization-result="optimizationResult"
            :kml-geojson="kmlGeojson"
            @mapClick="handleMapClick"
            @simulationProgress="p => simulationProgress = p"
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

    <!-- Modal de Benchmark -->
    <BenchmarkModal 
      :show="showBenchmarkModal" 
      :results="benchmarkResults"
      @close="showBenchmarkModal = false"
    />
  </div>
</template>

<style>
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: #cbd5e1;
  border-radius: 10px;
}
.dark .custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: #475569;
}
</style>
