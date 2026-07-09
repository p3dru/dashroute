import type { CollectionPoint, OptimizationResult } from '../types';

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

// Ouve as mensagens da thread principal
self.onmessage = async (e: MessageEvent<CollectionPoint[]>) => {
  const points = e.data;
  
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

    // 3. Executa a Heurística do Vizinho Mais Próximo
    const unvisited = [...points];
    // O depósito é sempre o primeiro ponto
    const route: CollectionPoint[] = [unvisited.shift() as CollectionPoint];
    
    let totalOptimizedDistance = 0; // em metros (se API) ou km (se fallback)

    // Precisamos guardar a ordem original para calcular a eficiência (comparando)
    let totalOriginalDistance = 0;
    
    // Calcula distância da ordem original
    for (let i = 0; i < points.length - 1; i++) {
      const current = points[i];
      const next = points[i + 1];
      if (!current || !next) continue;

      const row = distanceMatrix[i];
      if (useRealMatrix && row && row[i + 1] !== undefined) {
        totalOriginalDistance += row[i + 1]!;
      } else {
        totalOriginalDistance += calculateDistance(current, next);
      }
    }

    // Enquanto houver pontos não visitados...
    while (unvisited.length > 0) {
      const currentPoint = route[route.length - 1];
      if (!currentPoint) break;
      
      let nearestIndex = 0;
      let minCost = Infinity; // Custo = Duração ou Distância

      // Encontra o ponto mais "barato" a partir do atual
      for (let i = 0; i < unvisited.length; i++) {
        const candidatePoint = unvisited[i];
        if (!candidatePoint) continue;
        
        let cost = 0;
        let dist = 0;

        if (useRealMatrix) {
          const currentIndex = points.findIndex(p => p.id === currentPoint.id);
          const candidateIndex = points.findIndex(p => p.id === candidatePoint.id);
          
          if (currentIndex !== -1 && candidateIndex !== -1 && durationMatrix[currentIndex] && durationMatrix[currentIndex][candidateIndex] !== undefined) {
            cost = durationMatrix[currentIndex]![candidateIndex]!; // Otimiza por menor tempo!
            dist = distanceMatrix[currentIndex]?.[candidateIndex] || cost;
          } else {
            cost = calculateDistance(currentPoint, candidatePoint);
            dist = cost;
          }
        } else {
          cost = calculateDistance(currentPoint, candidatePoint);
          dist = cost;
        }

        if (cost < minCost) {
          minCost = cost;
          nearestIndex = i;
        }
      }

      // Se achou o melhor, adiciona à rota
      const nextPoint = unvisited.splice(nearestIndex, 1)[0];
      if (!nextPoint) continue;
      route.push(nextPoint);

      if (useRealMatrix) {
        const currentIndex = points.findIndex(p => p.id === currentPoint.id);
        const candidateIndex = points.findIndex(p => p.id === nextPoint.id);
        if (currentIndex !== -1 && candidateIndex !== -1 && distanceMatrix[currentIndex]) {
          totalOptimizedDistance += distanceMatrix[currentIndex][candidateIndex] || 0;
        }
      } else {
        totalOptimizedDistance += calculateDistance(currentPoint, nextPoint);
      }
    }

    // Normalizando distâncias para KM
    const origDistKm = useRealMatrix ? totalOriginalDistance / 1000 : totalOriginalDistance;
    const optDistKm = useRealMatrix ? totalOptimizedDistance / 1000 : totalOptimizedDistance;
    
    // Cálculo de eficiência
    const efficiencyGain = origDistKm > 0 
      ? ((origDistKm - optDistKm) / origDistKm) * 100 
      : 0;

    // 4. Se usamos a matriz real, vamos buscar a geometria (traçado perfeito das ruas)
    let geometry = null;
    let finalDistance = optDistKm;
    let finalDuration = optDistKm * 3; // Fallback estimativa (km * 3 = minutos)

    if (useRealMatrix) {
      // Faz fetch na Route API para pegar a geometria exata do caminho percorrido (na ordem otimizada)
      const orderedCoords = route.map(p => `${p.lng},${p.lat}`).join(';');
      const routeUrl = `http://router.project-osrm.org/route/v1/driving/${orderedCoords}?overview=full&geometries=geojson`;
      
      const routeRes = await fetch(routeUrl);
      const routeData = await routeRes.json();

      if (routeData.code === 'Ok' && routeData.routes && routeData.routes.length > 0) {
        geometry = routeData.routes[0].geometry; // Isso é um GeoJSON LineString!
        finalDistance = routeData.routes[0].distance / 1000; // km
        finalDuration = routeData.routes[0].duration / 60; // minutos
      }
    }

    const result: OptimizationResult = {
      route,
      totalDistance: Number(finalDistance.toFixed(2)),
      estimatedTime: Number(finalDuration.toFixed(0)), // minutos
      efficiencyGain: Number(efficiencyGain.toFixed(1)),
      geometry // Opcional, será lido pelo MapViewer
    };

    self.postMessage(result);
  } catch (err: any) {
    self.postMessage({ error: err.message });
  }
};
