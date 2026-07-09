import { ref } from 'vue';
import { kml } from '@tmcw/togeojson';
import type { FeatureCollection } from 'geojson';

export function useKML() {
  const kmlGeojson = ref<FeatureCollection | null>(null);
  const kmlError = ref<string | null>(null);

  const loadKML = (file: File) => {
    kmlError.value = null;

    if (!file.name.toLowerCase().endsWith('.kml')) {
      kmlError.value = 'Por favor, selecione um arquivo .kml válido.';
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        if (!text) throw new Error('Arquivo vazio');

        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(text, 'text/xml');
        
        // Converte o XML (KML) para GeoJSON usando @tmcw/togeojson
        const geojson = kml(xmlDoc) as FeatureCollection;
        kmlGeojson.value = geojson;
      } catch (err) {
        console.error(err);
        kmlError.value = 'Falha ao processar o arquivo KML.';
      }
    };

    reader.onerror = () => {
      kmlError.value = 'Erro ao ler o arquivo.';
    };

    reader.readAsText(file);
  };

  const clearKML = () => {
    kmlGeojson.value = null;
    kmlError.value = null;
  };

  return {
    kmlGeojson,
    kmlError,
    loadKML,
    clearKML
  };
}
