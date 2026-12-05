import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' : tous les chemins sont relatifs, pour que le même build marche
// dans un sous-dossier (thibaut-charron.com/dashboard) comme à la racine (NAS).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true }
});
