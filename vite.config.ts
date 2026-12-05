import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss()],
  build: { target: 'es2022', copyPublicDir: !isSsrBuild },
  // Bundle the router's conditional exports instead of relying on the function's file tracer.
  ssr: isSsrBuild ? { noExternal: ['react-router', 'react-router-dom'] } : undefined,
  server: { watch: { ignored: ['**/.browser-qa/**', '**/.npm-cache/**'] } },
}))
