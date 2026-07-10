import type { CollectionPoint, OptimizationResult, TSPWorkerMessage } from '../types';

/**
 * Calcula a distância em linha reta (apenas para fallback)
 */
const calculateDistance = (p1: CollectionPoint, p2: CollectionPoint): number => {
  const R = 6371; // Raio da Terra em km
  const dLat = (p2.lat - p1.lat) * Math.PI / 180;
  const dLon = (p2.lng - p1.lng) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(p1.lat * Math.PI / 180) * Math.cos(p2.lat * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

self.onmessage = async (e: MessageEvent<TSPWorkerMessage>) => {
  const { points, algorithm } = e.data;
  
  if (!points || points.length < 2) {
    throw new Error('É necessário ter no mínimo 2 pontos para otimização.');
  }

  try {
    // 1. Prepara a string de coordenadas para a API (lng,lat;lng,lat...)
    const coordsString = points.map(p => `${p.lng},${p.lat}`).join(';');

    // 2. Busca a matriz de duração e distância real (OSRM Table API)
    // Limite da API pública: 100 coordenadas.
    const tableUrl = `http://router.project-osrm.org/table/v1/driving/${coordsString}?annotations=duration,distance`;
    const tableRes = await fetch(tableUrl);
    const tableData = await tableRes.json();

    let useRealMatrix = false;
    let distanceMatrix: number[][] = [];
    let durationMatrix: number[][] = [];

    if (tableData.code === 'Ok' && tableData.distances && tableData.durations) {
      useRealMatrix = true;
      distanceMatrix = tableData.distances; // em metros
      durationMatrix = tableData.durations; // em segundos
    } else {
      console.warn("OSRM Table falhou, fazendo fallback para linha reta (Haversine).");
    }

    // Função auxiliar para pegar o custo entre dois índices originais
    const getCost = (i: number, j: number): number => {
      if (useRealMatrix && durationMatrix[i] && durationMatrix[i][j] !== undefined) {
        return durationMatrix[i][j] as number;
      }
      return calculateDistance(points[i] as CollectionPoint, points[j] as CollectionPoint);
    };

    const getDistance = (i: number, j: number): number => {
      if (useRealMatrix && distanceMatrix[i] && distanceMatrix[i][j] !== undefined) {
        return distanceMatrix[i][j] as number;
      }
      return calculateDistance(points[i] as CollectionPoint, points[j] as CollectionPoint);
    };

    // Distância original (sem otimizar)
    let totalOriginalDistance = 0;
    for (let i = 0; i < points.length - 1; i++) {
      totalOriginalDistance += getDistance(i, i + 1);
    }

    // Indices iniciais
    const pointIndices = Array.from({ length: points.length }, (_, i) => i);

    // ==========================================
    // ALGORITMO 1: NEAREST NEIGHBOR (Base)
    // ==========================================
    const solveNearestNeighbor = (): number[] => {
      const unvisited = [...pointIndices];
      const route = [unvisited.shift() as number]; // Depot
      
      while (unvisited.length > 0) {
        const current = route[route.length - 1] as number;
        let bestIndex = -1;
        let bestCost = Infinity;

        for (let i = 0; i < unvisited.length; i++) {
          const candidate = unvisited[i] as number;
          const cost = getCost(current, candidate);
          if (cost < bestCost) {
            bestCost = cost;
            bestIndex = i;
          }
        }
        const nextNode = unvisited.splice(bestIndex, 1)[0];
        if (nextNode !== undefined) route.push(nextNode);
      }
      return route;
    };

    // ==========================================
    // ALGORITMO 2: 2-OPT (Local Search)
    // ==========================================
    const calculateRouteCost = (route: number[]): number => {
      let cost = 0;
      for (let i = 0; i < route.length - 1; i++) {
        cost += getCost(route[i] as number, route[i+1] as number);
      }
      return cost;
    };

    const solve2Opt = (initialRoute: number[]): number[] => {
      let bestRoute = [...initialRoute];
      let bestCost = calculateRouteCost(bestRoute);
      let improved = true;

      while (improved) {
        improved = false;
        for (let i = 1; i < bestRoute.length - 2; i++) {
          for (let j = i + 1; j < bestRoute.length - 1; j++) {
            // Swap edges
            const currentCost = getCost(bestRoute[i-1] as number, bestRoute[i] as number) + getCost(bestRoute[j] as number, bestRoute[j+1] as number);
            const newCost = getCost(bestRoute[i-1] as number, bestRoute[j] as number) + getCost(bestRoute[i] as number, bestRoute[j+1] as number);
            
            if (newCost < currentCost) {
              // Reverter o segmento
              const newRoute = [
                ...bestRoute.slice(0, i),
                ...bestRoute.slice(i, j + 1).reverse(),
                ...bestRoute.slice(j + 1)
              ];
              bestRoute = newRoute;
              bestCost = calculateRouteCost(bestRoute);
              improved = true;
            }
          }
        }
      }
      return bestRoute;
    };

    // ==========================================
    // ALGORITMO 3: SIMULATED ANNEALING
    // ==========================================
    const solveSimulatedAnnealing = (initialRoute: number[]): number[] => {
      let currentRoute = [...initialRoute];
      let currentCost = calculateRouteCost(currentRoute);
      let bestRoute = [...currentRoute];
      let bestCost = currentCost;
      
      let temp = 10000;
      const coolingRate = 0.9995;
      const absoluteTemp = 0.00001;

      while (temp > absoluteTemp) {
        // Pega dois pontos aleatórios para trocar (exceto o depot no index 0)
        const i = Math.floor(Math.random() * (currentRoute.length - 1)) + 1;
        const j = Math.floor(Math.random() * (currentRoute.length - 1)) + 1;
        
        if (i !== j) {
          const newRoute = [...currentRoute];
          const tempVal = newRoute[i] as number;
          newRoute[i] = newRoute[j] as number;
          newRoute[j] = tempVal;
          
          const newCost = calculateRouteCost(newRoute);
          
          // Se for melhor, aceita. Se for pior, aceita com probabilidade
          if (newCost < currentCost || Math.random() < Math.exp((currentCost - newCost) / temp)) {
            currentRoute = newRoute;
            currentCost = newCost;
            
            if (currentCost < bestCost) {
              bestRoute = [...currentRoute];
              bestCost = currentCost;
            }
          }
        }
        temp *= coolingRate;
      }
      return bestRoute;
    };

    // Executa o algoritmo selecionado
    let finalIndices: number[] = [];
    const baseRoute = solveNearestNeighbor(); // Todos usam NN como base inicial

    if (algorithm === 'nearest') {
      finalIndices = baseRoute;
    } else if (algorithm === '2opt') {
      finalIndices = solve2Opt(baseRoute);
    } else if (algorithm === 'annealing') {
      finalIndices = solveSimulatedAnnealing(baseRoute);
    } else {
      finalIndices = baseRoute;
    }

    // Mapeia os índices de volta para os objetos de CollectionPoint
    const route = finalIndices.map(i => points[i] as CollectionPoint);

    // Calcula a distância final otimizada
    let totalOptimizedDistance = 0;
    for (let i = 0; i < finalIndices.length - 1; i++) {
      totalOptimizedDistance += getDistance(finalIndices[i] as number, finalIndices[i+1] as number);
    }

    // Normalizando distâncias para KM
    const origDistKm = useRealMatrix ? totalOriginalDistance / 1000 : totalOriginalDistance;
    const optDistKm = useRealMatrix ? totalOptimizedDistance / 1000 : totalOptimizedDistance;
    
    // Cálculo de eficiência
    const efficiencyGain = origDistKm > 0 
      ? ((origDistKm - optDistKm) / origDistKm) * 100 
      : 0;

    // 4. Busca a geometria (traçado perfeito das ruas)
    let geometry = null;
    let finalDistance = optDistKm;
    let finalDuration = optDistKm * 3; // Fallback estimativa (km * 3 = minutos)

    if (useRealMatrix) {
      const orderedCoords = route.map(p => `${p.lng},${p.lat}`).join(';');
      const routeUrl = `http://router.project-osrm.org/route/v1/driving/${orderedCoords}?overview=full&geometries=geojson`;
      
      const routeRes = await fetch(routeUrl);
      const routeData = await routeRes.json();

      if (routeData.code === 'Ok' && routeData.routes && routeData.routes.length > 0) {
        geometry = routeData.routes[0].geometry; // GeoJSON LineString
        finalDistance = routeData.routes[0].distance / 1000; // km
        finalDuration = routeData.routes[0].duration / 60; // minutos
      }
    }

    const result: OptimizationResult = {
      route,
      totalDistance: Number(finalDistance.toFixed(2)),
      estimatedTime: Number(finalDuration.toFixed(0)), // minutos
      efficiencyGain: Number(efficiencyGain.toFixed(1)),
      geometry
    };

    self.postMessage(result);
  } catch (err: any) {
    self.postMessage({ error: err.message });
  }
};
