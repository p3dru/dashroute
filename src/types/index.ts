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

export type OptimizationAlgorithm = 'nearest' | '2opt' | 'annealing' | 'genetic' | 'ant_colony' | 'benchmark' | 'manual';

export interface TSPWorkerMessage {
  points: CollectionPoint[];
  algorithm: OptimizationAlgorithm;
}

export interface BenchmarkResult {
  algorithmName: string;
  totalDistance: number; // Km
  executionTimeMs: number;
}
