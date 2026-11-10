import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

const lowMemoryBuild = process.env.FIGMA_LOW_MEMORY_BUILD === '1'

export default defineConfig({
  build: lowMemoryBuild
    ? {
        minify: false,
        reportCompressedSize: false,
        rollupOptions: {
          maxParallelFileOps: 20,
        },
      }
    : undefined,
  plugins: [
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react({
      // Story files export CSF objects, not React components. The React
      // plugin still injects a Fast Refresh accept hook into every .tsx,
      // which absorbs the HMR update without doing anything useful — so
      // edits to a `.stories.tsx` file silently no-op instead of bubbling
      // to a full iframe reload. Exclude them so changes propagate.
      exclude: [/\.stories\.tsx?$/],
      babel: { compact: lowMemoryBuild },
    }),
    tailwindcss(),
  ],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
