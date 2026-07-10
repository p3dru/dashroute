export interface CollectionPoint {
  id: string;
  lat: number;
  lng: number;
}

export interface OptimizationResult {
  route: CollectionPoint[];
  totalDistance: number; // Em quilômetros
  estimatedTime: number; // Em minutos
  efficiencyGain: number; // Percentual
  geometry?: any; // GeoJSON retornado pelo OSRM
}

export type OptimizationAlgorithm = 'nearest' | '2opt' | 'annealing';

export interface TSPWorkerMessage {
  points: CollectionPoint[];
  algorithm: OptimizationAlgorithm;
}
