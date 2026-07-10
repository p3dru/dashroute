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

    // ==========================================
    // ALGORITMO 4: ALGORITMO GENÉTICO (GA)
    // ==========================================
    const solveGeneticAlgorithm = (initialRoute: number[]): number[] => {
      const POPULATION_SIZE = 50;
      const GENERATIONS = 300;
      const MUTATION_RATE = 0.1;
      const numPoints = initialRoute.length;

      if (numPoints <= 3) return [...initialRoute];

      // Inicializar população (a base NN + rotas embaralhadas)
      let population: number[][] = [];
      population.push([...initialRoute]); // Garante que o melhor do NN tá dentro

      for (let i = 1; i < POPULATION_SIZE; i++) {
        const route = [...initialRoute];
        // Embaralha ignorando o depot [0]
        for (let k = route.length - 1; k > 1; k--) {
          const j = Math.floor(Math.random() * k) + 1;
          const temp = route[k] as number;
          route[k] = route[j] as number;
          route[j] = temp;
        }
        population.push(route);
      }

      let globalBestRoute = [...initialRoute];
      let globalBestCost = calculateRouteCost(globalBestRoute);

      for (let gen = 0; gen < GENERATIONS; gen++) {
        // Calcula fitness e acha o melhor
        const fitnesses = population.map(r => 1 / calculateRouteCost(r));
        const totalFitness = fitnesses.reduce((a, b) => a + b, 0);
        
        let currentBestCost = Infinity;
        let currentBestRoute: number[] = [];

        population.forEach((r, idx) => {
          const cost = calculateRouteCost(r);
          if (cost < currentBestCost) {
            currentBestCost = cost;
            currentBestRoute = [...r];
          }
        });

        if (currentBestCost < globalBestCost) {
          globalBestCost = currentBestCost;
          globalBestRoute = [...currentBestRoute];
        }

        // Seleção (Roulette Wheel) e Crossover (Order Crossover OX1)
        const newPopulation: number[][] = [ [...globalBestRoute] ]; // Elitismo

        while (newPopulation.length < POPULATION_SIZE) {
          // Seleciona pais
          const parent1 = selectParent(population, fitnesses, totalFitness);
          const parent2 = selectParent(population, fitnesses, totalFitness);

          // Crossover
          let child = crossoverOX1(parent1, parent2);
          
          // Mutação
          if (Math.random() < MUTATION_RATE) {
            const idx1 = Math.floor(Math.random() * (numPoints - 1)) + 1;
            const idx2 = Math.floor(Math.random() * (numPoints - 1)) + 1;
            const temp = child[idx1] as number;
            child[idx1] = child[idx2] as number;
            child[idx2] = temp;
          }
          
          newPopulation.push(child);
        }
        population = newPopulation;
      }

      return globalBestRoute;
    };

    const selectParent = (pop: number[][], fitnesses: number[], totalF: number): number[] => {
      let r = Math.random() * totalF;
      for (let i = 0; i < pop.length; i++) {
        r -= fitnesses[i] as number;
        if (r <= 0) return pop[i] as number[];
      }
      return pop[pop.length - 1] as number[];
    };

    const crossoverOX1 = (p1: number[], p2: number[]): number[] => {
      const start = Math.floor(Math.random() * (p1.length - 1)) + 1;
      const end = Math.floor(Math.random() * (p1.length - start)) + start;
      const child = new Array(p1.length).fill(-1);
      child[0] = p1[0]; // Depot
      
      for (let i = start; i <= end; i++) {
        child[i] = p1[i];
      }

      let p2Index = 1;
      for (let i = 1; i < child.length; i++) {
        if (child[i] === -1) {
          while (child.includes(p2[p2Index])) {
            p2Index++;
          }
          child[i] = p2[p2Index];
        }
      }
      return child;
    };

    // ==========================================
    // ALGORITMO 5: COLÔNIA DE FORMIGAS (ACO)
    // ==========================================
    const solveAntColony = (initialRoute: number[]): number[] => {
      const numPoints = initialRoute.length;
      if (numPoints <= 3) return [...initialRoute];

      const NUM_ANTS = 20;
      const ITERATIONS = 100;
      const ALPHA = 1.0; // Importância do Feromônio
      const BETA = 2.0;  // Importância da Visibilidade (1/distância)
      const EVAPORATION = 0.5;
      const Q = 100;

      // Inicializa Feromônios
      let pheromones: number[][] = Array(numPoints).fill(0).map(() => Array(numPoints).fill(1));
      
      let globalBestRoute = [...initialRoute];
      let globalBestCost = calculateRouteCost(globalBestRoute);

      for (let iter = 0; iter < ITERATIONS; iter++) {
        const antRoutes: number[][] = [];
        const antCosts: number[] = [];

        // Cada formiga constrói uma rota
        for (let ant = 0; ant < NUM_ANTS; ant++) {
          const unvisited = new Set(initialRoute.slice(1));
          const route = [initialRoute[0] as number];

          while (unvisited.size > 0) {
            const current = route[route.length - 1] as number;
            
            // Calcula probabilidades
            let probabilities = [];
            let totalProb = 0;
            
            for (const next of unvisited) {
              const cost = getCost(current, next);
              const visibility = 1 / (cost || 0.0001);
              const pheromone = pheromones[current]![next]!;
              const prob = Math.pow(pheromone, ALPHA) * Math.pow(visibility, BETA);
              probabilities.push({ next, prob });
              totalProb += prob;
            }

            // Seleciona o próximo nó (Roleta Baseada em Probabilidade)
            let r = Math.random() * totalProb;
            let selectedNext = probabilities[probabilities.length - 1]!.next;
            
            for (const p of probabilities) {
              r -= p.prob;
              if (r <= 0) {
                selectedNext = p.next;
                break;
              }
            }

            route.push(selectedNext);
            unvisited.delete(selectedNext);
          }

          antRoutes.push(route);
          const cost = calculateRouteCost(route);
          antCosts.push(cost);

          if (cost < globalBestCost) {
            globalBestCost = cost;
            globalBestRoute = [...route];
          }
        }

        // Evaporação do feromônio
        for (let i = 0; i < numPoints; i++) {
          const row = pheromones[i] as number[];
          for (let j = 0; j < numPoints; j++) {
            const v = row[j] as number;
            row[j] = v * (1 - EVAPORATION);
          }
        }

        // Depósito de novo feromônio pelas formigas
        for (let a = 0; a < NUM_ANTS; a++) {
          const route = antRoutes[a] as number[];
          const cost = antCosts[a] as number;
          const deposit = Q / cost;
          
          for (let i = 0; i < route.length - 1; i++) {
            const from = route[i] as number;
            const to = route[i+1] as number;
            const rowFrom = pheromones[from] as number[];
            const rowTo = pheromones[to] as number[];
            rowFrom[to] = (rowFrom[to] as number) + deposit;
            rowTo[from] = (rowTo[from] as number) + deposit; // Grafo Simétrico
          }
        }
      }
      return globalBestRoute;
    };

    // Executa o algoritmo selecionado
    let finalIndices: number[] = [];
    let benchmarkResults: any[] = [];
    const baseRoute = solveNearestNeighbor(); // Todos usam NN como base inicial

    if (algorithm === 'benchmark') {
      const algos = [
        { name: 'Vizinho Mais Próximo', fn: () => solveNearestNeighbor() },
        { name: '2-Opt Local Search', fn: () => solve2Opt(baseRoute) },
        { name: 'Simulated Annealing', fn: () => solveSimulatedAnnealing(baseRoute) },
        { name: 'Algoritmo Genético', fn: () => solveGeneticAlgorithm(baseRoute) },
        { name: 'Colônia de Formigas', fn: () => solveAntColony(baseRoute) }
      ];

      for (const algo of algos) {
        const start = performance.now();
        const routeIdx = algo.fn();
        const end = performance.now();
        
        let cost = 0;
        for (let i = 0; i < routeIdx.length - 1; i++) {
          cost += getDistance(routeIdx[i] as number, routeIdx[i+1] as number);
        }
        const distKm = useRealMatrix ? cost / 1000 : cost;

        benchmarkResults.push({
          algorithmName: algo.name,
          totalDistance: Number(distKm.toFixed(2)),
          executionTimeMs: Number((end - start).toFixed(1))
        });
      }
      
      // No modo benchmark, o retorno não é a rota, é a lista de comparações.
      self.postMessage({ benchmark: benchmarkResults });
      return;
    } else if (algorithm === 'nearest') {
      finalIndices = baseRoute;
    } else if (algorithm === '2opt') {
      finalIndices = solve2Opt(baseRoute);
    } else if (algorithm === 'annealing') {
      finalIndices = solveSimulatedAnnealing(baseRoute);
    } else if (algorithm === 'genetic') {
      finalIndices = solveGeneticAlgorithm(baseRoute);
    } else if (algorithm === 'ant_colony') {
      finalIndices = solveAntColony(baseRoute);
    } else if (algorithm === 'manual') {
      // Retorna exatamente a mesma ordem que foi passada (0, 1, 2, ...)
      finalIndices = Array.from({ length: points.length }, (_, i) => i);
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
