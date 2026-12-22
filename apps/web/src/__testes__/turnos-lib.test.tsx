import { textoFaixa, textoHora } from 'contratos';
import { describe, expect, it } from 'vitest';
import { corDoFio, corDoTexto } from '@/lib/cores';
import { fimDaRegua, segmentosDoDia, sobreposicoes } from '@/lib/turnos';

describe('textos de hora', () => {
  it('textoHora e textoFaixa', () => {
    expect(textoHora('07:30')).toBe('07h30');
    expect(textoHora('08:00')).toBe('08h');
    expect(textoHora('00:00')).toBe('00h');
    expect(textoFaixa('08:00', '20:00')).toBe('08h–20h');
  });
});

describe('cor do texto do bloco', () => {
  // [foco 19]
  it('corDoTexto', () => {
    expect(corDoTexto('#6E56A8')).toBe('#FFFFFF');
    expect(corDoTexto('#000000')).toBe('#FFFFFF');
    expect(corDoTexto('#FFFF00')).toBe('#1C2430');
    expect(corDoTexto('#FFFFFF')).toBe('#1C2430');
  });
});

describe('cor do fio do rascunho (6.294, item 255)', () => {
  // o traço de apoio do fio contrasta com a cor do serviço: escuro sobre cor clara, claro sobre cor escura
  it('corDoFio: escuro sobre o amarelo e o ciano claro, claro sobre o vinho e o azul-escuro', () => {
    expect(corDoFio('#FFE14D')).toBe('#1C2430');
    expect(corDoFio('#7DD3FC')).toBe('#1C2430');
    expect(corDoFio('#8E1B1B')).toBe('#FFFFFF');
    expect(corDoFio('#1E3A8A')).toBe('#FFFFFF');
  });
});

describe('régua do dia', () => {
  it('Pronto: o B vai até o dia seguinte, sem partir', () =>
    expect(segmentosDoDia([{ letra: 'A', inicio: '08:00', fim: '20:00' }, { letra: 'B', inicio: '20:00', fim: '08:00' }])).toEqual([
      { letra: 'A', ini: 480, fim: 1200 },
      { letra: 'B', ini: 1200, fim: 1920 },
    ]));

  // [foco 18]
  it('turno de 24h vai de 480 a 1920', () => expect(segmentosDoDia([{ letra: 'A', inicio: '08:00', fim: '08:00' }])).toEqual([{ letra: 'A', ini: 480, fim: 1920 }]));

  it('turno que termina à meia-noite fica em 960–1440', () =>
    expect(segmentosDoDia([{ letra: 'C', inicio: '16:00', fim: '00:00' }])).toEqual([{ letra: 'C', ini: 960, fim: 1440 }]));

  it('turno da madrugada fica no começo do dia', () => expect(segmentosDoDia([{ letra: 'A', inicio: '00:00', fim: '08:00' }])).toEqual([{ letra: 'A', ini: 0, fim: 480 }]));

  it('fimDaRegua: Pronto 1920, Bioma 1440, vazio 1440', () => {
    expect(fimDaRegua(segmentosDoDia([{ letra: 'A', inicio: '08:00', fim: '20:00' }, { letra: 'B', inicio: '20:00', fim: '08:00' }]))).toBe(1920);
    expect(fimDaRegua(segmentosDoDia([{ letra: 'A', inicio: '00:00', fim: '08:00' }, { letra: 'C', inicio: '16:00', fim: '00:00' }]))).toBe(1440);
    expect(fimDaRegua([])).toBe(1440);
  });

  it('sobreposição dos dois lados da meia-noite', () =>
    expect(sobreposicoes([{ letra: 'A', inicio: '07:00', fim: '19:00' }, { letra: 'B', inicio: '18:00', fim: '08:00' }])).toEqual([
      { letras: ['A', 'B'], ini: 420, fim: 480 },
      { letras: ['A', 'B'], ini: 1080, fim: 1140 },
    ]));

  it('sobreposição do turno que passa da meia-noite com o do dia seguinte', () =>
    expect(sobreposicoes([{ letra: 'B', inicio: '20:00', fim: '08:00' }, { letra: 'C', inicio: '06:00', fim: '10:00' }])).toEqual([
      { letras: ['B', 'C'], ini: 1800, fim: 1920 },
    ]));

  // [foco 18]
  it('segmentos do mesmo turno não se sobrepõem', () => expect(sobreposicoes([{ letra: 'B', inicio: '20:00', fim: '08:00' }])).toEqual([]));

  it('dois turnos de 24h se sobrepõem o dia todo, num trecho só', () =>
    expect(sobreposicoes([{ letra: 'A', inicio: '00:00', fim: '00:00' }, { letra: 'B', inicio: '12:00', fim: '12:00' }])).toEqual([
      { letras: ['A', 'B'], ini: 0, fim: 1440 },
    ]));

  it('o trecho que cruza a meia-noite sai inteiro, não em dois lados', () =>
    expect(sobreposicoes([{ letra: 'A', inicio: '00:00', fim: '00:00' }, { letra: 'B', inicio: '20:00', fim: '08:00' }])).toEqual([
      { letras: ['A', 'B'], ini: 1200, fim: 1920 },
    ]));

  it('os trechos saem em ordem de início, mesmo com vários pares', () => {
    const r = sobreposicoes([
      { letra: 'A', inicio: '08:00', fim: '20:00' },
      { letra: 'B', inicio: '19:00', fim: '23:00' },
      { letra: 'C', inicio: '07:00', fim: '09:00' },
    ]);
    expect(r.map((x) => x.ini)).toEqual([...r.map((x) => x.ini)].sort((a, b) => a - b));
    expect(r).toEqual([
      { letras: ['A', 'C'], ini: 480, fim: 540 },
      { letras: ['A', 'B'], ini: 1140, fim: 1200 },
    ]);
  });

  it('turnos que só se encostam não se sobrepõem', () =>
    expect(sobreposicoes([{ letra: 'A', inicio: '08:00', fim: '20:00' }, { letra: 'B', inicio: '20:00', fim: '08:00' }])).toEqual([]));
});
