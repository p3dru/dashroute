import type { CollectionPoint, OptimizationResult } from '../types';

// Fórmula de Haversine para calcular a distância entre dois pontos em km
function calculateDistance(p1: CollectionPoint, p2: CollectionPoint): number {
  const R = 6371; // Raio da Terra em km
  const dLat = (p2.lat - p1.lat) * (Math.PI / 180);
  const dLng = (p2.lng - p1.lng) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(p1.lat * (Math.PI / 180)) *
      Math.cos(p2.lat * (Math.PI / 180)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Algoritmo Heurístico: Vizinho Mais Próximo (Nearest Neighbor)
function optimizeRoute(points: CollectionPoint[]): OptimizationResult {
  if (points.length <= 1) {
    return { route: points, totalDistance: 0, estimatedTime: 0 };
  }

  const unvisited = [...points];
  const route: CollectionPoint[] = [];

  // Começamos pelo primeiro ponto da lista (ex: depósito/garagem)
  let current = unvisited.shift();
  if (!current) {
    return { route: points, totalDistance: 0, estimatedTime: 0 };
  }
  route.push(current);

  let totalDistance = 0;

  // Encontra o vizinho mais próximo iterativamente
  while (unvisited.length > 0) {
    let nearestIdx = 0;
    let minDistance = Infinity;

    for (let i = 0; i < unvisited.length; i++) {
      const node = unvisited[i];
      if (!node) continue;
      const dist = calculateDistance(current, node);
      if (dist < minDistance) {
        minDistance = dist;
        nearestIdx = i;
      }
    }

    totalDistance += minDistance;
    const nextNode = unvisited.splice(nearestIdx, 1)[0];
    if (nextNode) {
      current = nextNode;
      route.push(current);
    }
  }

  // Retorna ao ponto de partida (Fechando o ciclo do Caixeiro Viajante)
  const firstNode = route[0];
  if (firstNode) {
    const returnDist = calculateDistance(current, firstNode);
    totalDistance += returnDist;
    route.push(firstNode);
  }

  // Assumimos uma velocidade média urbana de 40 km/h para estimativa de tempo
  const averageSpeedKmH = 40;
  const estimatedTime = (totalDistance / averageSpeedKmH) * 60; // em minutos

  return {
    route,
    totalDistance,
    estimatedTime,
  };
}

// Listener principal do Web Worker
self.onmessage = (e: MessageEvent<CollectionPoint[]>) => {
  const points = e.data;
  
  // Vamos simular um cálculo mais demorado (ex: 1.5s) apenas para garantir 
  // que você consiga visualizar o estado de 'loading' na UI de forma fluída.
  // Em um caso real com centenas/milhares de pontos, o TSP exigiria esse tempo nativamente.
  setTimeout(() => {
    const result = optimizeRoute(points);
    self.postMessage(result);
  }, 1500);
};
