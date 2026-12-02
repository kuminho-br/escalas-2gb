import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// a versão que o rodapé da tela inicial mostra (6.102.1): o commit que a hospedagem está publicando e o dia do build, em Recife
const VERSAO = {
  commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || null,
  data: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife' }).format(new Date()),
};

export default defineConfig({
  define: { __VERSAO__: JSON.stringify(VERSAO) },
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: !process.env.VITEST }), react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { proxy: { '/api': 'http://localhost:8787' } },
  test: { environment: 'jsdom', testTimeout: 20_000, maxWorkers: 2, setupFiles: ['./src/__testes__/preparo.ts'], include: ['src/**/*.test.tsx'] },
});
