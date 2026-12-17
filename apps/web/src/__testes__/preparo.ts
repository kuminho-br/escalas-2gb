import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { esquecerASaidaDoModulo } from '@/laboratorio/modo';
import { esquecerUnidadeDaAba } from '@/lib/unidade-de-trabalho';

configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
  localStorage.clear();
  esquecerUnidadeDaAba();
  esquecerASaidaDoModulo();
  vi.unstubAllGlobals();
});
