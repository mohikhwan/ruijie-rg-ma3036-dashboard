import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const routerTarget = env.VITE_OPENWRT_URL || 'http://192.168.20.100:8088'

  return {
    base: './',
    plugins: [react(), tailwindcss()],
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      sourcemap: false,
      minify: 'esbuild',
    },
    server: {
      port: 5173,
      proxy: {
        '/cgi-bin/dashboard-api': {
          target: routerTarget,
          changeOrigin: true,
          secure: false,
        },
        '/ubus': {
          target: routerTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  }
})
