import { ref } from 'vue';

export interface GeocodingResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export function useGeocoding() {
  const isSearching = ref(false);
  const searchResults = ref<GeocodingResult[]>([]);
  const searchError = ref<string | null>(null);

  // Um simples timer para debounce
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const searchAddress = (query: string) => {
    if (!query || query.trim().length < 3) {
      searchResults.value = [];
      return;
    }

    if (debounceTimer) clearTimeout(debounceTimer);

    debounceTimer = setTimeout(async () => {
      isSearching.value = true;
      searchError.value = null;

      try {
        // Tenta identificar o padrão brasileiro: "Nome da Rua, Numero" e reverte para "Numero Nome da Rua" (preferência do Nominatim)
        let optimizedQuery = query;
        const match = query.match(/^(.*?),\s*(\d+)(.*)$/);
        
        if (match && match[1] && match[2] && match[3]) {
          const street = match[1].trim();
          const number = match[2].trim();
          const rest = match[3].trim();
          optimizedQuery = `${number} ${street} ${rest}`;
        }

        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(optimizedQuery)}&limit=5&countrycodes=br&addressdetails=1`;
        const res = await fetch(url, {
          headers: {
            'Accept-Language': 'pt-BR'
          }
        });
        
        if (!res.ok) throw new Error('Falha na busca de endereço');
        
        const data: GeocodingResult[] = await res.json();
        searchResults.value = data;
      } catch (err: any) {
        searchError.value = err.message;
        searchResults.value = [];
      } finally {
        isSearching.value = false;
      }
    }, 500); // 500ms debounce
  };

  const clearSearch = () => {
    searchResults.value = [];
    searchError.value = null;
  };

  return {
    isSearching,
    searchResults,
    searchError,
    searchAddress,
    clearSearch
  };
}
