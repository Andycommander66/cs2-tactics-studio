import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    exclude: ['cs2parser'],
  },
  worker: {
    format: 'es',
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      input: { index: 'index.html', diorama: 'src/landing/diorama.ts' },
      preserveEntrySignatures: 'exports-only',
      output: {
        // MkDocs versions this entry by content hash, independently of the workbench.
        entryFileNames: chunk => chunk.name === 'diorama' ? 'diorama.js' : 'assets/[name]-[hash].js',
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'scene-core';
          if (id.includes('@tiptap/') || id.includes('prosemirror')) return 'tiptap';
          if (
            id.includes('/marked/') ||
            id.includes('\\marked\\') ||
            id.includes('dompurify') ||
            id.includes('turndown')
          ) {
            return 'markdown';
          }
          if (id.includes('lucide-react')) return 'icons';
          if (id.includes('zustand') || id.includes('lz-string')) return 'state';
          if (id.includes('react-dom') || id.includes('/react/') || id.includes('\\react\\') || id.includes('scheduler')) {
            return 'react';
          }
        },
      },
    },
  },
});
