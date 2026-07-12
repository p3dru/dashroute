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

  const snapPointToRoad = async (lat: number, lng: number): Promise<{lat: number, lng: number}> => {
    try {
      // Usa a API Nearest do OSRM para encontrar a rua mais próxima num raio grande (ex: 2000m)
      const res = await fetch(`https://router.project-osrm.org/nearest/v1/driving/${lng},${lat}?number=1`);
      const data = await res.json();
      if (data.code === 'Ok' && data.waypoints && data.waypoints.length > 0) {
        return {
          lat: data.waypoints[0].location[1],
          lng: data.waypoints[0].location[0]
        };
      }
    } catch (e) {
      console.warn('Failed to snap point to road', e);
    }
    return { lat, lng };
  };

  const addPoint = async (lat: number, lng: number) => {
    if (points.value.length >= 40) {
      error.value = 'Limite máximo de 40 pontos alcançado (Restrição da API OSRM).';
      return;
    }
    
    // Ao invés de usar o clique cru que pode cair num prédio, atraímos para a rua
    const snapped = await snapPointToRoad(lat, lng);
    
    const isDepot = points.value.length === 0;
    const id = isDepot ? 'deposito-central' : `ponto-${Date.now()}`;
    points.value.push({ id, lat: snapped.lat, lng: snapped.lng });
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

  const generateRandomPoints = async (count: number = 15) => {
    if (count > 40) count = 40;
    const baseLat = -5.0892;
    const baseLng = -42.8016;
    
    isOptimizing.value = true; // Mostra loader enquanto busca o nearest de vários
    
    const newPoints: CollectionPoint[] = [];
    const depot = await snapPointToRoad(baseLat, baseLng);
    newPoints.push({ id: 'deposito-central', lat: depot.lat, lng: depot.lng });

    for (let i = 1; i < count; i++) {
      // Reduz o spread (0.15 para 0.05) para não cair muito fora da cidade/estado
      const lat = baseLat + (Math.random() - 0.5) * 0.05;
      const lng = baseLng + (Math.random() - 0.5) * 0.05;
      const snapped = await snapPointToRoad(lat, lng);
      
      newPoints.push({
        id: `ponto-${Date.now()}-${i}`,
        lat: snapped.lat,
        lng: snapped.lng,
      });
    }
    
    points.value = newPoints;
    isOptimizing.value = false;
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
