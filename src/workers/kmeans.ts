import type { CollectionPoint } from '../types';

export function kMeansClustering(points: CollectionPoint[], k: number): number[][] {
  const numPoints = points.length;
  // Index 0 is depot. We cluster points 1 to numPoints - 1.
  if (k <= 1 || numPoints <= 2) {
    const indices = [];
    for (let i = 1; i < numPoints; i++) indices.push(i);
    return [indices];
  }

  const actualK = Math.min(k, numPoints - 1);
  const centroids: { lat: number, lng: number }[] = [];
  const used = new Set<number>();

  // Init centroids randomly
  while (centroids.length < actualK) {
    const r = Math.floor(Math.random() * (numPoints - 1)) + 1;
    if (!used.has(r)) {
      used.add(r);
      const pt = points[r] as CollectionPoint;
      centroids.push({ lat: pt.lat, lng: pt.lng });
    }
  }

  let clusters: number[][] = [];
  let hasChanged = true;
  let iterations = 0;

  while (hasChanged && iterations < 100) {
    hasChanged = false;
    const newClusters: number[][] = Array(actualK).fill(0).map(() => []);

    // Assign points to nearest centroid
    for (let i = 1; i < numPoints; i++) {
      let minDist = Infinity;
      let bestC = 0;
      const pt = points[i] as CollectionPoint;
      for (let c = 0; c < actualK; c++) {
        const centroid = centroids[c] as {lat: number, lng: number};
        const dLat = pt.lat - centroid.lat;
        const dLng = pt.lng - centroid.lng;
        const dist = (dLat * dLat) + (dLng * dLng);
        if (dist < minDist) {
          minDist = dist;
          bestC = c;
        }
      }
      const cluster = newClusters[bestC] as number[];
      cluster.push(i);
    }

    // Recalculate centroids
    for (let c = 0; c < actualK; c++) {
      const cluster = newClusters[c] as number[];
      if (cluster.length === 0) continue;
      let sumLat = 0;
      let sumLng = 0;
      for (const idx of cluster) {
        const pt = points[idx] as CollectionPoint;
        sumLat += pt.lat;
        sumLng += pt.lng;
      }
      const avgLat = sumLat / cluster.length;
      const avgLng = sumLng / cluster.length;
      const centroid = centroids[c] as {lat: number, lng: number};

      // Small epsilon to detect changes
      if (Math.abs(centroid.lat - avgLat) > 1e-9 || Math.abs(centroid.lng - avgLng) > 1e-9) {
        hasChanged = true;
        centroids[c] = { lat: avgLat, lng: avgLng };
      }
    }
    
    clusters = newClusters;
    iterations++;
  }

  return clusters.filter(c => c.length > 0);
}
