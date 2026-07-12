import type { CollectionPoint, OptimizationResult, TSPWorkerMessage, VehicleRoute, RouteStep } from '../types';
import { kMeansClustering } from './kmeans';

const calculateDistance = (p1: CollectionPoint, p2: CollectionPoint): number => {
  const R = 6371; // km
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
  const { points, algorithm, vehicleCount } = e.data;
  
  if (!points || points.length < 2) {
    throw new Error('É necessário ter no mínimo 2 pontos para otimização.');
  }

  try {
    const coordsString = points.map(p => `${p.lng},${p.lat}`).join(';');
    const radiuses = points.map(() => 'unlimited').join(';');
    const tableUrl = `https://router.project-osrm.org/table/v1/driving/${coordsString}?annotations=duration,distance&radiuses=${radiuses}`;
    const tableRes = await fetch(tableUrl);
    const tableData = await tableRes.json();

    let useRealMatrix = false;
    let distanceMatrix: number[][] = [];
    let durationMatrix: number[][] = [];

    if (tableData.code === 'Ok' && tableData.distances && tableData.durations) {
      useRealMatrix = true;
      distanceMatrix = tableData.distances; 
      durationMatrix = tableData.durations; 
    }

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

    let totalOriginalDistance = 0;
    for (let i = 0; i < points.length - 1; i++) {
      totalOriginalDistance += getDistance(i, i + 1);
    }
    const origDistKm = useRealMatrix ? totalOriginalDistance / 1000 : totalOriginalDistance;

    const solveNearestNeighbor = (indices: number[]): number[] => {
      const unvisited = [...indices];
      const route = [unvisited.shift() as number];
      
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

    const calculateRouteCost = (route: number[]): number => {
      let cost = 0;
      for (let i = 0; i < route.length - 1; i++) {
        cost += getCost(route[i] as number, route[i+1] as number);
      }
      if (route.length > 1) {
        cost += getCost(route[route.length - 1] as number, route[0] as number);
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
            const currentCost = getCost(bestRoute[i-1] as number, bestRoute[i] as number) + getCost(bestRoute[j] as number, bestRoute[j+1] as number);
            const newCost = getCost(bestRoute[i-1] as number, bestRoute[j] as number) + getCost(bestRoute[i] as number, bestRoute[j+1] as number);
            
            if (newCost < currentCost) {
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

    const solveSimulatedAnnealing = (initialRoute: number[]): number[] => {
      let currentRoute = [...initialRoute];
      let currentCost = calculateRouteCost(currentRoute);
      let bestRoute = [...currentRoute];
      let bestCost = currentCost;
      
      let temp = 10000;
      const coolingRate = 0.9995;
      const absoluteTemp = 0.00001;

      while (temp > absoluteTemp) {
        const i = Math.floor(Math.random() * (currentRoute.length - 1)) + 1;
        const j = Math.floor(Math.random() * (currentRoute.length - 1)) + 1;
        
        if (i !== j) {
          const newRoute = [...currentRoute];
          const tempVal = newRoute[i] as number;
          newRoute[i] = newRoute[j] as number;
          newRoute[j] = tempVal;
          
          const newCost = calculateRouteCost(newRoute);
          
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

    const solveGeneticAlgorithm = (initialRoute: number[]): number[] => {
      const POPULATION_SIZE = 50;
      const GENERATIONS = 300;
      const MUTATION_RATE = 0.1;
      const numPoints = initialRoute.length;

      if (numPoints <= 3) return [...initialRoute];

      let population: number[][] = [];
      population.push([...initialRoute]); 

      for (let i = 1; i < POPULATION_SIZE; i++) {
        const route = [...initialRoute];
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
        child[0] = p1[0]; 
        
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

      for (let gen = 0; gen < GENERATIONS; gen++) {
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

        const newPopulation: number[][] = [ [...globalBestRoute] ]; 

        while (newPopulation.length < POPULATION_SIZE) {
          const parent1 = selectParent(population, fitnesses, totalFitness);
          const parent2 = selectParent(population, fitnesses, totalFitness);
          let child = crossoverOX1(parent1, parent2);
          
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

    const solveAntColony = (initialRoute: number[]): number[] => {
      const numPoints = initialRoute.length;
      if (numPoints <= 3) return [...initialRoute];

      const NUM_ANTS = 20;
      const ITERATIONS = 100;
      const ALPHA = 1.0; 
      const BETA = 2.0;  
      const EVAPORATION = 0.5;
      const Q = 100;

      let pheromones: number[][] = Array(points.length).fill(0).map(() => Array(points.length).fill(1));
      
      let globalBestRoute = [...initialRoute];
      let globalBestCost = calculateRouteCost(globalBestRoute);

      for (let iter = 0; iter < ITERATIONS; iter++) {
        const antRoutes: number[][] = [];
        const antCosts: number[] = [];

        for (let ant = 0; ant < NUM_ANTS; ant++) {
          const unvisited = new Set(initialRoute.slice(1));
          const route = [initialRoute[0] as number];

          while (unvisited.size > 0) {
            const current = route[route.length - 1] as number;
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

        for (let i = 0; i < points.length; i++) {
          const row = pheromones[i] as number[];
          for (let j = 0; j < points.length; j++) {
            const v = row[j] as number;
            row[j] = v * (1 - EVAPORATION);
          }
        }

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
            rowTo[from] = (rowTo[from] as number) + deposit; 
          }
        }
      }
      return globalBestRoute;
    };

    if (algorithm === 'benchmark') {
      const baseRoute = solveNearestNeighbor(Array.from({ length: points.length }, (_, i) => i));
      const algos = [
        { name: 'Vizinho Mais Próximo', fn: () => solveNearestNeighbor(baseRoute) },
        { name: '2-Opt Local Search', fn: () => solve2Opt(baseRoute) },
        { name: 'Simulated Annealing', fn: () => solveSimulatedAnnealing(baseRoute) },
        { name: 'Algoritmo Genético', fn: () => solveGeneticAlgorithm(baseRoute) },
        { name: 'Colônia de Formigas', fn: () => solveAntColony(baseRoute) }
      ];

      let benchmarkResults = [];
      for (const algo of algos) {
        const start = performance.now();
        const routeIdx = algo.fn();
        const end = performance.now();
        
        let cost = 0;
        for (let i = 0; i < routeIdx.length - 1; i++) {
          cost += getDistance(routeIdx[i] as number, routeIdx[i+1] as number);
        }
        if (routeIdx.length > 1) {
          cost += getDistance(routeIdx[routeIdx.length - 1] as number, routeIdx[0] as number);
        }
        const distKm = useRealMatrix ? cost / 1000 : cost;

        benchmarkResults.push({
          algorithmName: algo.name,
          totalDistance: Number(distKm.toFixed(2)),
          executionTimeMs: Number((end - start).toFixed(1))
        });
      }
      self.postMessage({ benchmark: benchmarkResults });
      return;
    }

    // CLUSTER-FIRST
    const clusters = algorithm === 'manual' 
      ? [Array.from({ length: points.length - 1 }, (_, i) => i + 1)] 
      : kMeansClustering(points, vehicleCount || 1);

    const vehicleColors = ['#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#f43f5e', '#14b8a6', '#f97316', '#6366f1', '#84cc16'];
    const vehicleRoutes: VehicleRoute[] = [];
    
    let globalOptimizedDistance = 0;
    let globalOptimizedTime = 0;

    for (let c = 0; c < clusters.length; c++) {
      // Sempre anexa o depósito ao cluster
      const cluster = clusters[c] as number[];
      const clusterIndices = [0, ...cluster];
      
      if (clusterIndices.length < 2) continue; // Pula caminhões vazios

      let finalIndices: number[] = [];
      const baseRoute = solveNearestNeighbor(clusterIndices);

      if (algorithm === 'nearest') {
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
        finalIndices = clusterIndices;
      } else {
        finalIndices = baseRoute;
      }

      // Adiciona o retorno ao depósito (Round-trip)
      if (finalIndices.length > 1) {
        finalIndices.push(finalIndices[0] as number);
      }

      const route = finalIndices.map(i => points[i] as CollectionPoint);

      let totalClusterDistance = 0;
      for (let i = 0; i < finalIndices.length - 1; i++) {
        totalClusterDistance += getDistance(finalIndices[i] as number, finalIndices[i+1] as number);
      }

      const clusterDistKm = useRealMatrix ? totalClusterDistance / 1000 : totalClusterDistance;
      
      let geometry = null;
      let finalDistance = clusterDistKm;
      let finalDuration = clusterDistKm * 3; // Fallback

      if (useRealMatrix) {
        const orderedCoords = route.map(p => `${p.lng},${p.lat}`).join(';');
        const routeRadiuses = route.map(() => 'unlimited').join(';');
        const routeUrl = `https://router.project-osrm.org/route/v1/driving/${orderedCoords}?overview=full&geometries=geojson&steps=true&radiuses=${routeRadiuses}`;
        
        const routeRes = await fetch(routeUrl);
        const routeData = await routeRes.json();

        let parsedSteps: RouteStep[] = [];

        if (routeData.code === 'Ok' && routeData.routes && routeData.routes.length > 0) {
          const mainRoute = routeData.routes[0];
          geometry = mainRoute.geometry; 
          finalDistance = mainRoute.distance / 1000; 
          finalDuration = mainRoute.duration / 60; 

          // Fazer o parse dos steps iterando pelos legs
          let accumulatedDistanceKm = 0;
          if (mainRoute.legs) {
            mainRoute.legs.forEach((leg: any) => {
              if (leg.steps) {
                leg.steps.forEach((step: any) => {
                  if (step.maneuver) {
                    const stepDistance = step.distance || 0;
                    parsedSteps.push({
                      instruction: step.maneuver.instruction || (step.name ? `Siga pela ${step.name}` : 'Siga em frente'),
                      distance: stepDistance,
                      maneuver: step.maneuver.type + (step.maneuver.modifier ? `-${step.maneuver.modifier}` : ''),
                      distanceTraveled: accumulatedDistanceKm
                    });
                    accumulatedDistanceKm += (stepDistance / 1000);
                  }
                });
              }
            });
          }
        }

        globalOptimizedDistance += finalDistance;
        globalOptimizedTime += finalDuration;

        vehicleRoutes.push({
          id: c + 1,
          color: vehicleColors[c % vehicleColors.length] as string,
          route,
          distance: Number(finalDistance.toFixed(2)),
          time: Number(finalDuration.toFixed(0)),
          geometry,
          steps: parsedSteps
        });
      } else {
        globalOptimizedDistance += finalDistance;
        globalOptimizedTime += finalDuration;

        vehicleRoutes.push({
          id: c + 1,
          color: vehicleColors[c % vehicleColors.length] as string,
          route,
          distance: Number(finalDistance.toFixed(2)),
          time: Number(finalDuration.toFixed(0))
        });
      }
    }

    const efficiencyGain = origDistKm > 0 
      ? ((origDistKm - globalOptimizedDistance) / origDistKm) * 100 
      : 0;

    const result: OptimizationResult = {
      routes: vehicleRoutes,
      totalDistance: Number(globalOptimizedDistance.toFixed(2)),
      estimatedTime: Number(globalOptimizedTime.toFixed(0)),
      efficiencyGain: Number(efficiencyGain.toFixed(1))
    };

    self.postMessage(result);
  } catch (err: any) {
    self.postMessage({ error: err.message });
  }
};
