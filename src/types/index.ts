export interface CollectionPoint {
  id: string;
  lat: number;
  lng: number;
}

export interface OptimizationResult {
  route: CollectionPoint[];
  totalDistance: number; // in kilometers
  estimatedTime: number; // in minutes
}
