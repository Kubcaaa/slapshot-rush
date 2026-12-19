import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // Chemins relatifs seulement pour le build (GitHub Pages sous /slapshot-rush/) ;
  // le serveur de dev reste à la racine de http://localhost:5173/.
  base: command === 'build' ? './' : '/',
  server: { port: 5173, open: false },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
}));
