import { defineConfig } from 'vite';
import pkg from './package.json';

// `base: './'` keeps every URL relative so the build works from any sub-path
// (itch.io serves HTML5 games from a nested folder).
export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(pkg.version) }, // shown on the start menu; the one place it is written is package.json
  publicDir: 'public', // public/assets/** is copied to dist/assets/**
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'bundle', // JS goes to dist/bundle/ so it never mixes with dist/assets/ (game art + audio)
    sourcemap: false,
    chunkSizeWarningLimit: 1600, // Phaser alone is ~1.2 MB minified
    rollupOptions: {
      output: {
        // Keep Phaser in its own chunk so game-code changes don't bust its cache.
        manualChunks: (id: string) => (id.includes('node_modules/phaser') ? 'phaser' : undefined),
      },
    },
  },
  server: { port: 8000, open: false },
});
