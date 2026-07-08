import { ref, toRaw } from 'vue';
import type { CollectionPoint, OptimizationResult } from '../types';

export function useRouteOptimizer() {
  const points = ref<CollectionPoint[]>([]);
  const isOptimizing = ref(false);
  const optimizationResult = ref<OptimizationResult | null>(null);
  const error = ref<string | null>(null);

  /**
   * Gera pontos de coleta simulados ao redor de uma coordenada central.
   */
  const generateRandomPoints = (count: number = 15) => {
    // Coordenadas centrais base (ex: Centro de São Paulo)
    const baseLat = -23.5505;
    const baseLng = -46.6333;
    
    const newPoints: CollectionPoint[] = [];
    
    // O primeiro ponto será sempre o Depósito/Base
    newPoints.push({ id: 'deposito-central', lat: baseLat, lng: baseLng });

    for (let i = 1; i < count; i++) {
      newPoints.push({
        id: `ponto-coleta-${i}`,
        // Adiciona um fator aleatório para espalhar os pontos pela cidade
        lat: baseLat + (Math.random() - 0.5) * 0.15,
        lng: baseLng + (Math.random() - 0.5) * 0.15,
      });
    }
    
    points.value = newPoints;
    optimizationResult.value = null; // Reseta resultados anteriores
  };

  /**
   * Inicia o processo de otimização acionando o Web Worker de forma assíncrona.
   */
  const optimizeRoute = () => {
    if (points.value.length < 2) {
      error.value = 'É necessário ter no mínimo 2 pontos (depósito + 1 coleta) para otimizar.';
      return;
    }

    isOptimizing.value = true;
    error.value = null;

    // No Vite, podemos instanciar o worker com suporte a módulos passando o caminho
    // e instanciando dinamicamente usando import.meta.url
    const worker = new Worker(new URL('../workers/tspWorker.ts', import.meta.url), {
      type: 'module'
    });

    // Quando o worker terminar a matemática pesada:
    worker.onmessage = (e: MessageEvent<OptimizationResult>) => {
      optimizationResult.value = e.data;
      isOptimizing.value = false;
      worker.terminate(); // Libera memória finalizando o worker
    };

    // Caso algo falhe dentro do worker:
    worker.onerror = (err) => {
      console.error('Erro no TSP Worker:', err);
      error.value = 'Falha ao realizar a otimização da rota.';
      isOptimizing.value = false;
      worker.terminate();
    };

    // Usamos 'toRaw' para remover o Proxy do Vue 3, passando apenas o JS Object puro (Plain Object)
    // para o worker, pois o algoritmo de clonagem estruturada (structured clone) performa melhor sem Proxies.
    const rawPoints = structuredClone(toRaw(points.value));
    worker.postMessage(rawPoints);
  };

  return {
    points,
    isOptimizing,
    optimizationResult,
    error,
    generateRandomPoints,
    optimizeRoute
  };
}
