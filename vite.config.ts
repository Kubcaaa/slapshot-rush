import { defineConfig } from 'vite';

export default defineConfig({
  // Chemins relatifs : le jeu marche à la racine (dev) comme sous /slapshot-rush/ (GitHub Pages).
  base: './',
  server: { port: 5173, open: false },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
