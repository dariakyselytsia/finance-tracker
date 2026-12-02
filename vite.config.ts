import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Served from GitHub Pages at /<repo name>/.
  base: '/finance-tracker/',
  plugins: [react()],
  // The Firestore SDK alone is ~600 kB minified; that's expected for this app.
  build: { chunkSizeWarningLimit: 1000 },
});
