import { ref, watch, onMounted } from 'vue';

export function useTheme() {
  // Start with dark mode by default as requested
  const isDark = ref(true);

  const toggleTheme = () => {
    isDark.value = !isDark.value;
  };

  watch(isDark, (val) => {
    if (val) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  });

  onMounted(() => {
    // Check local storage or system preference if desired, but user wants dark by default.
    // For now, we force dark on load if it's the default, or read from storage.
    const stored = localStorage.getItem('theme');
    if (stored === 'light') {
      isDark.value = false;
    } else {
      isDark.value = true;
    }
    
    // Initial class set
    if (isDark.value) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  });

  return {
    isDark,
    toggleTheme
  };
}
