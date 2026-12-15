import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { definirLaboratorioAberto } from '@/laboratorio/modo';
import { esquecerUnidadeDaAba } from '@/lib/unidade-de-trabalho';

configure({ asyncUtilTimeout: 5000 });

// o Laboratório vem fechado (6.213); os testes dele rodam com ele aberto, e `laboratorio-fechado.test.tsx` prova o fechado
beforeEach(() => definirLaboratorioAberto(true));

afterEach(() => {
  cleanup();
  localStorage.clear();
  esquecerUnidadeDaAba();
  vi.unstubAllGlobals();
});
