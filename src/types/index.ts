export interface CollectionPoint {
  id: string;
  lat: number;
  lng: number;
}

export interface VehicleRoute {
  id: number;
  color: string;
  route: CollectionPoint[];
  distance: number; // Em quilômetros
  time: number; // Em minutos
  geometry?: any; // GeoJSON retornado pelo OSRM
}

export interface OptimizationResult {
  totalDistance: number; // Soma global
  estimatedTime: number; // Soma global
  efficiencyGain: number;
  routes: VehicleRoute[]; // Rotas particionadas
}

export type OptimizationAlgorithm = 'nearest' | '2opt' | 'annealing' | 'genetic' | 'ant_colony' | 'benchmark' | 'manual';

export interface TSPWorkerMessage {
  points: CollectionPoint[];
  algorithm: OptimizationAlgorithm;
  vehicleCount?: number; // Para Cluster-First
}

export interface BenchmarkResult {
  algorithmName: string;
  totalDistance: number; // Km
  executionTimeMs: number;
}
