import { ref, toRaw, watch, onMounted } from 'vue';
import type { CollectionPoint, OptimizationResult, OptimizationAlgorithm, TSPWorkerMessage, BenchmarkResult } from '../types';

export function useRouteOptimizer() {
  const points = ref<CollectionPoint[]>([]);
  const isOptimizing = ref(false);
  const optimizationResult = ref<OptimizationResult | null>(null);
  const error = ref<string | null>(null);
  const selectedAlgorithm = ref<OptimizationAlgorithm>('2opt');
  const benchmarkResults = ref<BenchmarkResult[]>([]);
  const vehicleCount = ref(1);

  // Persistence Key
  const STORAGE_KEY = 'ecoroutes_points';

  onMounted(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        points.value = JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved points', e);
      }
    }
  });

  watch(points, (newVal) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toRaw(newVal)));
    // Reset route when points change
    optimizationResult.value = null;
  }, { deep: true });

  const addPoint = (lat: number, lng: number) => {
    if (points.value.length >= 40) {
      error.value = 'Limite máximo de 40 pontos alcançado (Restrição da API OSRM).';
      return;
    }
    const isDepot = points.value.length === 0;
    const id = isDepot ? 'deposito-central' : `ponto-${Date.now()}`;
    points.value.push({ id, lat, lng });
  };

  const removePoint = (id: string) => {
    points.value = points.value.filter(p => p.id !== id);
    error.value = null; // Limpa erros de limite caso existam
  };

  const reorderPoint = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex === 0 || toIndex === 0) return; // Não reordena depósito
    const newPoints = [...points.value];
    const [moved] = newPoints.splice(fromIndex, 1);
    if(moved) {
      newPoints.splice(toIndex, 0, moved);
      points.value = newPoints;
      selectedAlgorithm.value = 'manual';
      optimizeRoute(); // Força recálculo
    }
  };

  const clearPoints = () => {
    points.value = [];
    error.value = null;
  };

  const generateRandomPoints = (count: number = 15) => {
    if (count > 40) count = 40;
    const baseLat = -23.5505;
    const baseLng = -46.6333;
    
    const newPoints: CollectionPoint[] = [];
    newPoints.push({ id: 'deposito-central', lat: baseLat, lng: baseLng });

    for (let i = 1; i < count; i++) {
      newPoints.push({
        id: `ponto-${Date.now()}-${i}`,
        lat: baseLat + (Math.random() - 0.5) * 0.15,
        lng: baseLng + (Math.random() - 0.5) * 0.15,
      });
    }
    
    points.value = newPoints;
  };

  const optimizeRoute = () => {
    if (points.value.length < 2) {
      error.value = 'É necessário ter no mínimo 2 pontos para otimizar.';
      return;
    }

    isOptimizing.value = true;
    error.value = null;

    const worker = new Worker(new URL('../workers/tspWorker.ts', import.meta.url), {
      type: 'module'
    });

    worker.onmessage = (e: MessageEvent<OptimizationResult | { error: string } | { benchmark: BenchmarkResult[] }>) => {
      isOptimizing.value = false;
      
      if ('error' in e.data) {
        error.value = e.data.error;
        optimizationResult.value = null;
      } else if ('benchmark' in e.data) {
        benchmarkResults.value = e.data.benchmark;
      } else {
        optimizationResult.value = e.data;
      }
      worker.terminate();
    };

    worker.onerror = (err) => {
      isOptimizing.value = false;
      error.value = 'Falha crítica ao executar o worker de otimização.';
      console.error(err);
      worker.terminate();
    };

    const payload: TSPWorkerMessage = {
      points: JSON.parse(JSON.stringify(points.value)),
      algorithm: selectedAlgorithm.value,
      vehicleCount: vehicleCount.value
    };
    worker.postMessage(payload);
  };

  // Se a rota for editada ou o algoritmo for alterado e tínhamos um resultado antes, reotimiza se tiver + de 2 pontos
  watch([points, selectedAlgorithm, vehicleCount], ([newPoints, _, __], [oldPoints, ___, ____]) => {
    if (optimizationResult.value && newPoints.length >= 2) {
      optimizeRoute();
    }
  }, { deep: true });

  return {
    points,
    isOptimizing,
    optimizationResult,
    benchmarkResults,
    error,
    selectedAlgorithm,
    vehicleCount,
    addPoint,
    removePoint,
    clearPoints,
    reorderPoint,
    generateRandomPoints,
    optimizeRoute
  };
}
