import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
// este pacote só mapeia o nome sem a extensão
import '@fontsource/big-shoulders-display/700';
import './estilo.css';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { criarQueryClient } from './lib/consultas';
import { criarRoteador } from './roteador';
import { pintarTemaGuardado } from './lib/tema-da-inicial';

// o tema que este aparelho guardou, antes do primeiro desenho (o que vale é o da conta, que chega depois)
pintarTemaGuardado();

const queryClient = criarQueryClient();
const router = criarRoteador(queryClient);

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
