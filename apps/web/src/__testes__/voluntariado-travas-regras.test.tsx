import type { ServicoNoVoluntariado } from 'contratos';
import { describe, expect, it } from 'vitest';
import { diasMudados, faixasSoNosServicos, fimDoMesSeguinte, rascunhosDoBloco, situacaoDoBloco, type Marcas, mesclarComOServidor } from '@/lib/voluntariado';

// 6.186.1: o que o serviço faz com o horário do voluntariado (ocupa, trava). Dados fictícios.
const B1 = { inicio: 0, fim: 480 };
const B2 = { inicio: 480, fim: 960 };
const B3 = { inicio: 960, fim: 1440 };
const servico = (data: string, inicio: string, fim: string, consideraVoluntariado = false, rotulo = 'Pronto 8h às 8h'): ServicoNoVoluntariado => ({ data, inicio, fim, servico: rotulo.split(' ')[0]!, cor: 'x', rotulo, consideraVoluntariado });
const marcas = (data: string, ...f: { inicio: number; fim: number }[]): Marcas => new Map([[data, f]]);
const D = '2026-12-16';

describe('a situação do bloco (6.186.1)', () => {
  it('sem serviço: marcado se há marca (mesmo que parcial), livre se não', () => {
    expect(situacaoDoBloco(D, B2, new Map(), []).situacao).toBe('livre');
    expect(situacaoDoBloco(D, B2, marcas(D, { inicio: 600, fim: 660 }), []).situacao).toBe('marcado');
  });

  it('o serviço que toca o bloco, mesmo em parte, ocupa o bloco inteiro (Review Focus 1)', () => {
    // 10h às 14h num bloco 8h às 16h
    expect(situacaoDoBloco(D, B2, new Map(), [servico(D, '10:00', '14:00')]).situacao).toBe('ocupado');
    // o Pronto 8h às 8h: o dia seguinte começa com a parte dele até 8h, que toca o bloco 0h às 8h
    expect(situacaoDoBloco('2026-12-17', B1, new Map(), [servico('2026-12-17', '00:00', '08:00')]).situacao).toBe('ocupado');
    expect(situacaoDoBloco(D, B2, new Map(), [servico(D, '16:00', '24:00')]).situacao).toBe('livre');
    // o de outro dia não conta
    expect(situacaoDoBloco(D, B2, new Map(), [servico('2026-12-15', '08:00', '16:00')]).situacao).toBe('livre');
  });

  it('travado: marca no bloco e um serviço que considera o voluntariado; o que não considera só ocupa', () => {
    const pjes = servico(D, '16:00', '24:00', true, 'PJES 16h às 24h');
    const r = situacaoDoBloco(D, B3, marcas(D, B3), [pjes]);
    expect([r.situacao, r.servico?.rotulo]).toEqual(['travado', 'PJES 16h às 24h']);
    // sem marca: ocupado; com serviço que não considera: ocupado, mesmo marcado
    expect(situacaoDoBloco(D, B3, new Map(), [pjes]).situacao).toBe('ocupado');
    expect(situacaoDoBloco(D, B3, marcas(D, B3), [servico(D, '16:00', '24:00')]).situacao).toBe('ocupado');
    // marca em outro bloco não trava este
    expect(situacaoDoBloco(D, B3, marcas(D, B1), [pjes]).situacao).toBe('ocupado');
  });
});

describe('o corpo do PATCH e a janela (6.186.1)', () => {
  it('diasMudados leva só os dias cujas faixas mudaram, com o dia apagado como lista vazia', () => {
    const antes: Marcas = new Map([['2026-12-20', [B1]], ['2026-12-21', [B2]], ['2026-12-22', [B3]]]);
    const depois: Marcas = new Map([['2026-12-20', [B1]], ['2026-12-21', [B2, B3]], ['2026-12-23', [B1]]]);
    expect(diasMudados(antes, depois)).toEqual([
      { data: '2026-12-21', faixas: [{ inicio: '08:00', fim: '24:00' }] },
      { data: '2026-12-22', faixas: [] },
      { data: '2026-12-23', faixas: [{ inicio: '00:00', fim: '08:00' }] },
    ]);
    expect(diasMudados(antes, new Map(antes))).toEqual([]);
    // um dia sem chave e um dia com lista vazia são o mesmo
    expect(diasMudados(new Map(), new Map([['2026-12-20', []]]))).toEqual([]);
  });

  it('faixasSoNosServicos guarda só o que cai nos blocos com serviço (o que o "Limpar" e o "Copiar" não podem tirar)', () => {
    expect(faixasSoNosServicos([{ inicio: 0, fim: 1440 }], [B1, B2, B3], D, [servico(D, '16:00', '24:00', true)])).toEqual([B3]);
    expect(faixasSoNosServicos([{ inicio: 480, fim: 1100 }], [B1, B2, B3], D, [servico(D, '16:00', '24:00', true)])).toEqual([{ inicio: 960, fim: 1100 }]);
    expect(faixasSoNosServicos([B1], [B1, B2, B3], D, [])).toEqual([]);
  });

  it('o fim do mês seguinte', () => {
    expect(fimDoMesSeguinte('2026-12-13')).toBe('2027-01-31');
    expect(fimDoMesSeguinte('2027-01-05')).toBe('2027-02-28');
    expect(fimDoMesSeguinte('2026-11-30')).toBe('2026-12-31');
  });
});


describe('o mês que o servidor trouxe de novo, com mudança por salvar (6.186.1)', () => {
  const blocos = [{ inicio: 0, fim: 480 }, { inicio: 480, fim: 960 }, { inicio: 960, fim: 1440 }];
  const servico = { data: '2026-12-19', inicio: '08:00', fim: '16:00', servico: 'Pronto', cor: '#2F8F5B', rotulo: 'Pronto 8h às 16h', consideraVoluntariado: false };
  const marcas = (dias: Record<string, [number, number][]>) => new Map(Object.entries(dias).map(([d, fs]) => [d, fs.map(([inicio, fim]) => ({ inicio, fim }))]));

  it('o dia mudado fica com o que a pessoa fez fora dos blocos com serviço, e o dia sem mudança vem do servidor', () => {
    const base = marcas({ '2026-12-20': [[0, 480]] });
    const local = marcas({ '2026-12-19': [[0, 960]], '2026-12-20': [[0, 480]] });
    const servidor = marcas({ '2026-12-20': [[480, 960]] });
    const r = mesclarComOServidor(local, base, servidor, blocos, [servico], () => true);
    expect(r.get('2026-12-19')).toEqual([{ inicio: 0, fim: 480 }]);
    expect(r.get('2026-12-20')).toEqual([{ inicio: 480, fim: 960 }]);
  });

  it('o dia que deixou de ser editável volta ao do servidor', () => {
    const r = mesclarComOServidor(marcas({ '2026-12-13': [[0, 480]] }), marcas({}), marcas({}), blocos, [], (d) => d >= '2026-12-14');
    expect(r.get('2026-12-13') ?? []).toEqual([]);
  });
});


describe('os blocos com serviço em rascunho (6.276)', () => {
  const rascunho = (data: string, inicio: string, fim: string, rotulo = 'Pronto 8h às 8h'): ServicoNoVoluntariado => servico(data, inicio, fim, false, rotulo);

  it('devolve o serviço em rascunho que toca o bloco, mesmo em parte, e nenhum dos outros dias', () => {
    const r = rascunho(D, '10:00', '14:00');
    expect(rascunhosDoBloco([r], [], D, B2)).toEqual([r]);
    expect(rascunhosDoBloco([r], [], D, B1)).toEqual([]);
    expect(rascunhosDoBloco([r], [], '2026-12-17', B2)).toEqual([]);
  });

  it('devolve vazio quando um serviço que vale toca o mesmo bloco: vale o desenho do que vale', () => {
    const r = rascunho(D, '10:00', '14:00');
    expect(rascunhosDoBloco([r], [servico(D, '08:00', '12:00')], D, B2)).toEqual([]);
    // o serviço que vale em outro bloco não tira o rascunho deste
    expect(rascunhosDoBloco([r], [servico(D, '00:00', '06:00')], D, B2)).toEqual([r]);
  });

  it('o que passa da meia-noite dá a parte certa no dia seguinte', () => {
    const noite = [rascunho(D, '20:00', '24:00', 'Noturno 20h às 8h'), rascunho('2026-12-17', '00:00', '08:00', 'Noturno até 8h')];
    expect(rascunhosDoBloco(noite, [], D, B3).map((x) => x.rotulo)).toEqual(['Noturno 20h às 8h']);
    expect(rascunhosDoBloco(noite, [], '2026-12-17', B1).map((x) => x.rotulo)).toEqual(['Noturno até 8h']);
    expect(rascunhosDoBloco(noite, [], '2026-12-17', B2)).toEqual([]);
  });

  it('o rascunho não entra na situação do bloco: ele não ocupa nem trava', () => {
    // `situacaoDoBloco` só recebe os serviços que valem; com o do rascunho de fora, o bloco segue livre ou marcado
    expect(situacaoDoBloco(D, B2, new Map(), []).situacao).toBe('livre');
    expect(situacaoDoBloco(D, B2, marcas(D, { inicio: 600, fim: 660 }), []).situacao).toBe('marcado');
  });
});
