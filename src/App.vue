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
import { Navigation as NavigationIcon, Settings2, BarChart2, PlayCircle, StopCircle } from '@lucide/vue'

type ViewMode = 'waypoints' | 'setup' | 'kpis' | 'navigation'
const currentView = ref<ViewMode | null>('waypoints')
const mapViewerRef = ref<any>(null)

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
  <div class="h-screen w-screen bg-[#0B0F19] text-slate-300 font-sans overflow-hidden relative">
    
    <!-- Mapa em Tela Cheia (Background Absoluto) -->
    <main class="absolute inset-0 w-full h-full z-0">
      <MapViewer 
        ref="mapViewerRef"
        :points="points" 
        :optimization-result="optimizationResult"
        :kml-geojson="kmlGeojson"
        @mapClick="handleMapClick"
        @simulationProgress="p => simulationProgress = p"
      />
    </main>

    <!-- Top Command Navbar -->
    <nav class="absolute top-0 left-0 right-0 h-16 bg-[#1E293B]/90 backdrop-blur-md border-b border-[#334155] z-50 flex items-center justify-between px-6 shadow-2xl">
      <!-- Logo -->
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 bg-[#1E293B] border border-[#334155] rounded-none flex items-center justify-center overflow-hidden">
          <img src="/favicon.png" alt="Atlas Basis Logo" class="w-full h-full object-cover opacity-90" />
        </div>
        <div>
          <h1 class="text-lg font-black text-white tracking-tight uppercase">Atlas <span class="text-[#A3E635]">Basis</span></h1>
          <p class="text-sm font-bold text-slate-400 font-mono tracking-widest uppercase">Otimização Tática</p>
        </div>
      </div>

      <!-- Navigation Tabs & Panels -->
      <div class="flex items-center gap-2 h-full flex-1 justify-center relative">
        
        <!-- WAYPOINTS TAB -->
        <div class="relative h-full flex items-center">
          <button 
            @click="currentView = currentView === 'waypoints' ? null : 'waypoints'"
            :class="[
              'h-full px-6 flex items-center gap-2 text-base font-bold font-mono tracking-widest uppercase transition-all border-b-2',
              currentView === 'waypoints' ? 'text-[#A3E635] border-[#A3E635] bg-[#A3E635]/5' : 'text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-800/50'
            ]"
          >
            <MapPin class="w-4 h-4" /> Waypoints
          </button>
          
          <aside v-if="currentView === 'waypoints'" class="absolute top-full mt-2 left-0 w-[420px] bg-[#1E293B]/95 backdrop-blur-md border border-[#334155] p-5 flex flex-col shadow-2xl pointer-events-auto h-auto max-h-[calc(100vh-100px)] z-[60]">
            <h2 class="text-base font-bold text-white mb-4 uppercase tracking-widest font-mono border-b border-[#334155] pb-2">Busca & Zonas</h2>
            <div class="mb-5"><SearchAddress @select-address="addPoint" /></div>
            <div class="mb-5">
              <div class="relative">
                <input type="file" id="kml-upload" accept=".kml" @change="handleFileChange" class="hidden" />
                <div class="flex gap-2">
                  <label for="kml-upload" class="flex-1 flex items-center justify-center gap-2 py-3 border border-dashed border-[#A3E635]/50 hover:bg-[#A3E635]/10 text-[#A3E635] text-sm font-mono rounded-none cursor-pointer transition-colors">
                    <span v-if="!kmlGeojson">IMPORTAR KML</span>
                    <span v-else>KML CARREGADO</span>
                  </label>
                  <button v-if="kmlGeojson" @click="clearKML" class="px-4 bg-red-900/30 text-red-400 border border-red-500/30 text-sm font-mono hover:bg-red-900/50 transition-colors">X</button>
                </div>
              </div>
              <p v-if="kmlError" class="text-xs font-mono text-red-500 mt-2">{{ kmlError }}</p>
            </div>
            <div class="flex-1 min-h-[300px] flex flex-col border border-[#334155] bg-[#0B0F19]">
              <div class="flex items-center justify-between p-3 border-b border-[#334155] bg-[#0F172A]">
                <h2 class="text-sm font-bold text-white uppercase tracking-widest font-mono">Waypoints ({{ points.length }})</h2>
                <button @click="clearPoints" :disabled="isOptimizing || points.length === 0" class="text-slate-400 hover:text-red-400 disabled:opacity-50" title="Limpar Lista"><Trash2 class="w-4 h-4" /></button>
              </div>
              <div class="flex-1 overflow-y-auto p-2 space-y-2 custom-scrollbar">
                <div v-if="points.length === 0" class="text-center py-8">
                  <MapPin class="w-8 h-8 mx-auto text-[#334155] mb-3" />
                  <p class="text-xs text-slate-500 font-mono uppercase">Sys. Empty</p>
                </div>
                <div v-for="(point, index) in points" :key="point.id" :draggable="index !== 0" @dragstart="handleDragStart($event, index)" @dragover.prevent="handleDragOver" @dragenter.prevent @drop.prevent="handleDrop($event, index)" :class="['flex items-center justify-between p-3 bg-[#0F172A] border transition-all rounded-none', index === 0 ? 'border-[#334155]' : 'cursor-grab active:cursor-grabbing hover:border-slate-500', draggedIndex === index ? 'opacity-50 border-[#A3E635]' : 'border-transparent']">
                  <div class="flex items-center gap-3 overflow-hidden">
                    <span class="flex-shrink-0 w-6 h-6 flex items-center justify-center text-xs font-bold font-mono border" :class="index === 0 ? 'bg-red-500/20 text-red-400 border-red-500/50' : 'bg-[#1E293B] text-slate-300 border-[#334155]'">{{ index === 0 ? 'D' : index }}</span>
                    <div class="truncate">
                      <p class="text-sm font-medium text-slate-300 truncate">{{ point.id }}</p>
                      <p class="text-xs text-[#A3E635]/70 font-mono">{{ point.lat.toFixed(4) }}, {{ point.lng.toFixed(4) }}</p>
                    </div>
                  </div>
                  <button @click="removePoint(point.id)" :disabled="isOptimizing" class="p-1.5 text-slate-500 hover:text-red-400 transition-colors disabled:opacity-50"><Trash2 class="w-4 h-4" /></button>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <!-- SETUP & OPS TAB -->
        <div class="relative h-full flex items-center">
          <button 
            @click="currentView = currentView === 'setup' ? null : 'setup'"
            :class="[
              'h-full px-6 flex items-center gap-2 text-base font-bold font-mono tracking-widest uppercase transition-all border-b-2',
              currentView === 'setup' ? 'text-[#A3E635] border-[#A3E635] bg-[#A3E635]/5' : 'text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-800/50'
            ]"
          >
            <Settings2 class="w-4 h-4" /> Setup & Ops
          </button>
          
          <aside v-if="currentView === 'setup'" class="absolute top-full mt-2 left-1/2 -translate-x-1/2 w-[420px] bg-[#1E293B]/95 backdrop-blur-sm border border-[#334155] p-5 flex flex-col shadow-2xl pointer-events-auto z-[60]">
            <h2 class="text-base font-bold text-white mb-4 uppercase tracking-widest font-mono border-b border-[#334155] pb-2">Configuração de Roteamento</h2>
            <div class="mb-6 flex flex-col gap-4">
              <div>
                <label class="text-sm font-bold text-slate-400 font-mono uppercase mb-2 block">Algoritmo TSP</label>
                <select v-model="selectedAlgorithm" class="w-full bg-[#0F172A] border border-[#334155] text-slate-200 rounded-none p-3 text-sm font-mono outline-none focus:border-[#A3E635] transition-colors cursor-pointer">
                  <option value="nearest">Nearest Neighbor (Rápido)</option>
                  <option value="2opt">2-Opt Local Search (Equilibrado)</option>
                  <option value="annealing">Simulated Annealing (Preciso)</option>
                  <option value="manual">Manual (Sem otimização)</option>
                </select>
              </div>
              <div>
                <label class="text-sm font-bold text-slate-400 font-mono uppercase mb-2 block">Número de Veículos (K-Means)</label>
                <input type="number" v-model.number="vehicleCount" min="1" max="10" class="w-full bg-[#0F172A] border border-[#334155] text-slate-200 rounded-none p-3 text-sm font-mono outline-none focus:border-[#A3E635] transition-colors" />
              </div>
            </div>
            <h2 class="text-base font-bold text-white mb-4 uppercase tracking-widest font-mono border-b border-[#334155] pb-2">Execução</h2>
            <div class="grid grid-cols-2 gap-3 mb-4">
              <button @click="runBenchmark" :disabled="isOptimizing || points.length < 2" class="flex items-center justify-center gap-2 py-3 bg-[#0B0F19] border border-indigo-500/50 hover:bg-indigo-500/10 text-indigo-400 text-sm font-mono rounded-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                <Activity class="w-4 h-4" /> Benchmark
              </button>
              <button @click="() => generateRandomPoints(10)" :disabled="isOptimizing" class="flex items-center justify-center gap-2 py-3 bg-[#0F172A] hover:bg-[#334155] text-slate-300 text-sm font-mono rounded-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                <Shuffle class="w-4 h-4" /> +10 Randômicos
              </button>
            </div>
            <button @click="optimizeRoute" :disabled="isOptimizing || points.length < 2" class="w-full flex items-center justify-center gap-2 py-4 bg-[#A3E635] hover:bg-[#84cc16] text-[#0B0F19] rounded-none font-black text-lg uppercase tracking-wider transition-all disabled:opacity-50 disabled:cursor-not-allowed">
              <Play v-if="!isOptimizing" class="w-5 h-5" />
              <span v-if="isOptimizing" class="w-5 h-5 rounded-none border-2 border-[#0B0F19]/30 border-t-[#0B0F19] animate-spin"></span>
              {{ isOptimizing ? 'PROCESSANDO...' : 'INICIAR ROTAS (TSP)' }}
            </button>
            <div v-if="error" class="mt-4 p-4 bg-red-900/20 text-red-400 text-sm font-mono border border-red-500/50 flex items-start gap-2">
              <AlertCircle class="w-5 h-5 mt-0.5 flex-shrink-0" />
              <p>{{ error }}</p>
            </div>
          </aside>
        </div>

        <!-- NAVIGATION TAB -->
        <div class="relative h-full flex items-center">
          <button 
            @click="currentView = currentView === 'navigation' ? null : 'navigation'"
            :disabled="!optimizationResult"
            :class="[
              'h-full px-6 flex items-center gap-2 text-base font-bold font-mono tracking-widest uppercase transition-all border-b-2 disabled:opacity-30 disabled:cursor-not-allowed',
              currentView === 'navigation' ? 'text-[#F97316] border-[#F97316] bg-[#F97316]/5' : 'text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-800/50'
            ]"
          >
            <NavigationIcon class="w-4 h-4" /> Navegação
          </button>
          
          <aside v-if="currentView === 'navigation'" class="absolute top-full mt-2 left-1/2 -translate-x-1/2 w-[420px] pointer-events-auto flex flex-col h-[500px] z-[60]">
            <TurnByTurnPanel v-if="optimizationResult && optimizationResult.routes.length > 0" :result="optimizationResult" :simulationProgress="simulationProgress" class="h-full w-full" />
          </aside>
        </div>

        <!-- KPIs TAB -->
        <div class="relative h-full flex items-center">
          <button 
            @click="currentView = currentView === 'kpis' ? null : 'kpis'"
            :disabled="!optimizationResult"
            :class="[
              'h-full px-6 flex items-center gap-2 text-base font-bold font-mono tracking-widest uppercase transition-all border-b-2 disabled:opacity-30 disabled:cursor-not-allowed',
              currentView === 'kpis' ? 'text-[#38BDF8] border-[#38BDF8] bg-[#38BDF8]/5' : 'text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-800/50'
            ]"
          >
            <BarChart2 class="w-4 h-4" /> KPIs & Comparativo
          </button>
          
          <aside v-if="currentView === 'kpis'" class="absolute top-full mt-2 right-0 w-[420px] pointer-events-auto flex flex-col gap-4 z-[60]">
            <KpiCards :is-optimizing="isOptimizing" :result="optimizationResult" />
            <div class="w-full" v-if="optimizationResult && points.length > 1">
              <EfficiencyChart :points="points" :result="optimizationResult" />
            </div>
          </aside>
        </div>
      </div>

      <!-- Simulation Action -->
      <div class="flex items-center justify-end min-w-[200px]">
        <button 
          v-if="optimizationResult && (!mapViewerRef?.isSimulating)"
          @click="mapViewerRef?.startSimulation()"
          class="bg-[#F97316] hover:bg-[#c2410c] text-[#0B0F19] font-bold py-2 px-5 border border-[#F97316] hover:border-white shadow-[0_0_15px_rgba(249,115,22,0.3)] transition-all flex items-center gap-2 uppercase font-mono text-sm tracking-wider"
        >
          <PlayCircle class="w-5 h-5" /> PLAY SIM 3D
        </button>
        <button 
          v-if="mapViewerRef?.isSimulating"
          @click="mapViewerRef?.stopSimulation()"
          class="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-5 border border-red-500 hover:border-white shadow-[0_0_15px_rgba(220,38,38,0.3)] transition-all flex items-center gap-2 uppercase font-mono text-sm tracking-wider"
        >
          <StopCircle class="w-5 h-5" /> STOP SIM
        </button>
      </div>
    </nav>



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
