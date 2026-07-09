<script setup lang="ts">
import { ref, watch } from 'vue';
import { Search, MapPin, Loader2 } from '@lucide/vue';
import { useGeocoding, type GeocodingResult } from '../composables/useGeocoding';

const emit = defineEmits<{
  (e: 'selectAddress', lat: number, lng: number): void
}>();

const { isSearching, searchResults, searchAddress, clearSearch } = useGeocoding();
const query = ref('');
const showDropdown = ref(false);

watch(query, (newVal) => {
  if (newVal.length >= 3) {
    showDropdown.value = true;
    searchAddress(newVal);
  } else {
    clearSearch();
    showDropdown.value = false;
  }
});

const handleSelect = (result: GeocodingResult) => {
  const lat = parseFloat(result.lat);
  const lng = parseFloat(result.lon);
  
  // Formatando para exibir só o essencial (rua, bairro, cidade) no input
  query.value = result.display_name.split(',').slice(0, 3).join(','); 
  
  emit('selectAddress', lat, lng);
  showDropdown.value = false;
  clearSearch();
};

const handleBlur = () => {
  // Atraso curto para dar tempo de clicar no dropdown
  setTimeout(() => {
    showDropdown.value = false;
  }, 200);
};

const handleFocus = () => {
  if (searchResults.value.length > 0) {
    showDropdown.value = true;
  }
};
</script>

<template>
  <div class="relative w-full">
    <div class="relative flex items-center">
      <Search class="absolute left-3 w-4 h-4 text-slate-400" />
      <input 
        v-model="query"
        @blur="handleBlur"
        @focus="handleFocus"
        type="text" 
        placeholder="Buscar endereço..." 
        class="w-full pl-9 pr-10 py-2.5 bg-slate-50 dark:bg-slate-700/50 border border-slate-200 dark:border-slate-600 rounded-lg text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
      />
      <Loader2 v-if="isSearching" class="absolute right-3 w-4 h-4 text-emerald-500 animate-spin" />
    </div>

    <!-- Dropdown Results -->
    <div 
      v-if="showDropdown && searchResults.length > 0" 
      class="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl overflow-hidden z-50 max-h-60 overflow-y-auto custom-scrollbar"
    >
      <button 
        v-for="result in searchResults" 
        :key="result.place_id"
        @click="handleSelect(result)"
        class="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700/50 border-b border-slate-100 dark:border-slate-700/50 last:border-0 transition-colors group flex gap-3 items-start"
      >
        <MapPin class="w-4 h-4 text-slate-400 group-hover:text-emerald-500 mt-0.5 flex-shrink-0" />
        <span class="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
          {{ result.display_name }}
        </span>
      </button>
    </div>
  </div>
</template>
