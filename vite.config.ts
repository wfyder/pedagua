import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { apiPlugin } from './server/vite-api'
import { catalog, levels } from './server/monitor'

export default defineConfig(({ mode }) => {
  const variables = loadEnv(mode, process.cwd(), ['XAI_', 'PEDAGUA_', 'GEOCODESAL_'])
  for (const [key, value] of Object.entries(variables)) process.env[key] ??= value
  return {
    plugins: [apiPlugin(), react(), tailwind()],
    define: { __SIMULATED_CATALOG__: JSON.stringify(catalog), __MAP_LEGEND__: JSON.stringify(Object.values(levels).map(({ rotulo, cor }) => ({ rotulo, cor }))) },
    server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/grok api key.txt', '**/server/**', '**/api/**'] } },
  }
})
