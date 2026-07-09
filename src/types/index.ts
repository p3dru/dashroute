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
