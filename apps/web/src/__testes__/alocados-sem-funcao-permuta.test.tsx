import type { EfetivoDoDia, SemFuncaoNoEfetivo } from 'contratos';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.138 (item 152): a placa de "Alocados sem função" mostra a permuta com o desenho da 6.125 (selo "Saiu", nome de quem saiu riscado, linha tracejada). Dia fictício 3/12/2026; nomes fictícios.
const DIA = '2026-12-03';
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B' };
const militar = (nome: string, extra: Partial<SemFuncaoNoEfetivo['militares'][number]> = {}): SemFuncaoNoEfetivo['militares'][number] => ({
  alocacaoId: `a-${nome}`, militarId: `m-${nome}`, posto: 'SD', nomeGuerra: nome, servico: PRONTO, motorista: false, cnh: [], ...extra,
});
const grupo = (militares: SemFuncaoNoEfetivo['militares']): SemFuncaoNoEfetivo[] => [{ escalaId: 'e1', escala: 'Ordinário', inicio: '08:00', fim: '20:00', militares }];
const efetivo = (semFuncao: SemFuncaoNoEfetivo[]): EfetivoDoDia => ({ data: DIA, meta: { origem: 'padrao', total: 0, ativadas: 0 }, guarnicoes: [], desativadas: [], cotas: [], semEscala: [], semFuncao });
function api(semFuncao: SemFuncaoNoEfetivo[]) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: efetivo(semFuncao) },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
  });
}
const faixa = async () => within(await screen.findByRole('region', { name: 'Alocados sem função' }));
const placa = (nome: string) => screen.getByRole('group', { name: new RegExp(`^SD ${nome}`) });
const saiu = (el: HTMLElement) => el.querySelector('[data-permuta-de]') as HTMLElement | null;

describe('a permuta em "Alocados sem função" (6.138)', () => {
  it('a placa de quem entrou por permuta mostra o selo "Saiu" e o nome de quem saiu riscado', async () => {
    api(grupo([militar('MOURA', { permutaDe: { posto: 'SD', nomeGuerra: 'LIMA' } })]));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await faixa();
    const permuta = saiu(placa('MOURA'))!;
    expect(permuta).not.toBeNull();
    // o mesmo desenho da placa da guarnição (6.125): o selo com a palavra "Saiu", o nome riscado e a linha tracejada de quem assume
    const selo = within(permuta).getByText('Saiu').closest('[data-selo-saiu]') as HTMLElement;
    expect(selo.querySelector('svg')).not.toBeNull();
    expect(within(permuta).getByText('SD LIMA').tagName).toBe('S');
    expect(placa('MOURA').querySelector('[data-divisoria]')).not.toBeNull();
    // quem entrou continua na placa, com o serviço, e conta como um alocado (a permuta não muda a contagem)
    expect(within(placa('MOURA')).getByText('MOURA')).toBeInTheDocument();
    expect(within(placa('MOURA')).getByText('Pronto')).toBeInTheDocument();
    expect((await faixa()).getByText('1')).toBeInTheDocument();
  });

  it('a placa sem permuta não mostra o selo', async () => {
    api(grupo([militar('MOURA', { permutaDe: { posto: 'SD', nomeGuerra: 'LIMA' } }), militar('SANTOS'), militar('PAIVA', { permutaDe: null })]));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await faixa();
    expect(saiu(placa('MOURA'))).not.toBeNull();
    for (const nome of ['SANTOS', 'PAIVA']) {
      expect(saiu(placa(nome)), nome).toBeNull();
      expect(within(placa(nome)).queryByText('Saiu'), nome).toBeNull();
      expect(placa(nome).querySelector('[data-divisoria]'), nome).toBeNull();
    }
    expect(document.querySelectorAll('[data-selo-saiu]')).toHaveLength(1);
  });

  // Review Focus 4: a placa da lista nunca é estreita (largura toda no celular, 14 rem a partir do sm) e não é o trecho de 55 px da linha do tempo: o "Saiu" fica ao lado do ⇄, e o ⇄ sozinho
  // fica só para a placa que pede `servicoSoSeAmplo` (a da guarnição)
  it('em espaço estreito a placa mostra só o "⇄": a da lista não é estreita, então a palavra fica, e a placa cabe na largura do celular', async () => {
    api(grupo([militar('MOURA', { permutaDe: { posto: 'SD', nomeGuerra: 'LIMA' } })]));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await faixa();
    const selo = saiu(placa('MOURA'))!.querySelector('[data-selo-saiu]') as HTMLElement;
    expect(within(selo).getByText('Saiu')).not.toHaveClass('hidden');
    // a largura da placa: a do cartão no celular (sem rolagem para o lado) e 14 rem a partir do sm
    expect(placa('MOURA')).toHaveClass('w-full', 'sm:w-56');
    // o leitor de tela ouve "Permuta: Saiu SD LIMA", antes da matrícula e do serviço
    expect(saiu(placa('MOURA'))!.textContent).toBe('Permuta:SaiuSD LIMA');
  });

  it('quem saiu e não está na lista não aparece: só o nome riscado dentro da placa de quem entrou', async () => {
    api(grupo([militar('MOURA', { permutaDe: { posto: 'SD', nomeGuerra: 'LIMA' } })]));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    const f = await faixa();
    // não há uma segunda placa para o LIMA: o nome dele aparece uma vez, riscado, na placa do MOURA
    expect(f.getAllByText('SD LIMA')).toHaveLength(1);
    expect(f.queryByRole('group', { name: /^SD LIMA/ })).toBeNull();
    expect(f.getAllByRole('group').filter((g) => /^SD /.test(g.getAttribute('aria-label') ?? ''))).toHaveLength(1);
  });
});
