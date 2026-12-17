import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import type { MeuServico } from 'contratos';
import { describe, expect, it } from 'vitest';
import { ProximosServicos } from '@/componentes/inicio/ProximosServicos';
import { corLegivel } from '@/lib/cores';
import { abrir } from './apoio';
import { apiDaMinhaEscala, servico as servicoDaMinhaEscala } from './apoio-minha-escala';
import { fixarHoje } from './relogio-fixo';

// 6.246: o fio dos Próximos serviços (tela inicial) e a Minha escala mostram a cor ajustada (`corLegivel`), como o resto do sistema desde a 6.240. A cor do cadastro não muda.
// A verde do Pronto (#2F8F5B) a `corLegivel` escurece; a amarelo-claro (#FFE680) volta igual (texto escuro).
fixarHoje('2026-12-08');
const VERDE = '#2F8F5B';
const AMARELA = '#FFE680';
const emRgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

const dosProximos = (cor: string): MeuServico => ({
  alocacaoId: 'a-1', data: '2026-11-26', inicio: '07:00', fim: '19:00', servico: 'Pronto', cor, turno: 'B', escala: 'Ordinário', unidadeSigla: '1ª SB', unidadeId: 'u-1sb', estado: 'publicada', emRetificacao: false, dosOficiais: false,
  guarnicao: 'ABT', funcao: 'Combatente', composicao: [],
});

describe.each([VERDE, AMARELA])('a cor %s do serviço', (cor) => {
  const ajustada = corLegivel(cor).fundo;

  it('o fio da placa dos Próximos serviços e a cor que o painel usa são a ajustada', async () => {
    const raiz = createRootRoute({ component: () => <ProximosServicos servicos={[dosProximos(cor)]} agora={new Date('2026-11-20T10:00:00')} /> });
    render(<RouterProvider router={createRouter({ routeTree: raiz, history: createMemoryHistory({ initialEntries: ['/'] }) }) as never} />);
    const secao = await screen.findByRole('region', { name: 'Seus próximos serviços' });
    const placa = within(secao).getByRole('button', { name: /Abrir o serviço$/ });
    expect(placa.querySelector<HTMLElement>('[data-fio]')!.style.backgroundColor).toBe(emRgb(ajustada));
    expect(placa.style.getPropertyValue('--cor')).toBe(ajustada);
  });

  it('a Minha escala: o próximo serviço e a linha da lista levam a cor ajustada na variável --cor', async () => {
    apiDaMinhaEscala([servicoDaMinhaEscala('s3', 9, { cor }), servicoDaMinhaEscala('s5', 15, { cor })]);
    abrir('/minha-escala?mes=2026-12');
    const proximo = await screen.findByRole('region', { name: 'Próximo serviço' });
    expect(proximo.style.getPropertyValue('--cor')).toBe(ajustada);
    expect(document.querySelector<HTMLElement>('.me-item')!.style.getPropertyValue('--cor')).toBe(ajustada);
  });
});

describe('a premissa dos testes', () => {
  it('a verde é ajustada e a amarela volta igual', () => {
    expect(corLegivel(VERDE).fundo).not.toBe(VERDE);
    expect(corLegivel(AMARELA).fundo).toBe(AMARELA);
  });
});
