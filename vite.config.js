import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import { demoServer } from './demo-server.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '');
  /* máy chủ demo chỉ gắn khi `npm run dev` + VITE_CMS_DEMO=1 (không bao giờ có trong bản build) */
  const demo = env.VITE_CMS_DEMO === '1';
  return {
    plugins: [react(), tailwindcss(), ...(demo ? [demoServer()] : [])],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { port: 5190, strictPort: true },
  };
});
