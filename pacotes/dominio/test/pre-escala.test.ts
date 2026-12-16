import { describe, expect, it } from 'vitest';
import { cicloDe, detectarEquipeInicial, equipeDoDia, gerarPreEscala, type Remocao } from '../src/pre-escala.ts';

const militar = (mat: string, equipe: string) => ({ mat, jornada: 'PRONTO', equipe, secao: '1ª SB' });
const militares = [militar('100001-1', 'ALFA'), militar('100002-2', 'BRAVO'), militar('100003-3', 'CHARLIE'), militar('100004-4', 'DELTA')];
const op = { mes: '2026-11', secao: '1ª SB', equipeDia1: 'ALFA' };
// com ALFA no dia 01, o dia 12 (índice 11) é da DELTA
const doDia12 = '100004-4';
const tem = (novas: { mat: string; dia: string; turno: string }[], mat: string, dia: string, turno: string) =>
  novas.some((n) => n.mat === mat && n.dia === dia && n.turno === turno);

describe('pré-escala com remoções', () => {
  it('o dia 12 é da DELTA', () => {
    expect(equipeDoDia('ALFA', 11)).toBe('DELTA');
  });

  it('removido nao volta', () => {
    const remocoes: Remocao[] = [{ mat: doDia12, dia: '2026-11-12', servico: 'Pronto', turno: 'A' }];
    const r = gerarPreEscala([], militares, { ...op, remocoes });
    expect(tem(r.novas, doDia12, '2026-11-12', 'A')).toBe(false);
    expect(tem(r.novas, doDia12, '2026-11-12', 'B')).toBe(true);
    expect(r.puladas).toContainEqual({ chave: `${doDia12}|2026-11-12|A`, existente: 'removido' });
    expect(r.avisos).toContain('1 vaga(s) foram mantidas sem o militar porque o escalante o removeu.');
    expect(r.avisos.some((a) => a.includes('já estavam ocupadas'))).toBe(false);
  });

  it('removido nao volta mesmo gerando de novo sobre o que já existe', () => {
    const remocoes: Remocao[] = [{ mat: doDia12, dia: '2026-11-12', servico: 'Pronto', turno: 'A' }];
    const primeira = gerarPreEscala([], militares, { ...op, remocoes });
    // a primeira já não traz o removido (sem isso, ele existiria e a segunda geração também não criaria nada)
    expect(tem(primeira.novas, doDia12, '2026-11-12', 'A')).toBe(false);
    const segunda = gerarPreEscala(primeira.novas, militares, { ...op, remocoes });
    expect(segunda.novas).toEqual([]);
    expect(segunda.puladas).toContainEqual({ chave: `${doDia12}|2026-11-12|A`, existente: 'removido' });
    expect(tem([...primeira.novas, ...segunda.novas], doDia12, '2026-11-12', 'A')).toBe(false);
  });

  it('remocao de outro servico nao bloqueia', () => {
    const remocoes: Remocao[] = [{ mat: doDia12, dia: '2026-11-12', servico: 'Saldo', turno: 'A' }];
    const r = gerarPreEscala([], militares, { ...op, remocoes });
    expect(tem(r.novas, doDia12, '2026-11-12', 'A')).toBe(true);
    expect(r.puladas).toEqual([]);
  });

  it('sem remocoes igual ao protótipo', () => {
    const existentes = [{ mat: '100001-1', dia: '2026-11-01', servico: 'Bioma', turno: 'A' }];
    expect(gerarPreEscala(existentes, militares, { ...op, remocoes: [] })).toEqual(gerarPreEscala(existentes, militares, op));
  });

  it('equipe vazia nao lanca', () => {
    const r = gerarPreEscala([], militares.slice(0, 3), op);
    expect(r.avisos).toContain('A equipe DELTA não tem militares do Pronto na seção "1ª SB"; nenhum serviço foi gerado para os dias dela.');
    expect(r.porEquipe.DELTA.alocacoes).toBe(0);
  });

  it('ciclo atravessa a virada do mês', () => {
    expect(equipeDoDia('ALFA', 28)).toBe('ALFA');
    expect(equipeDoDia('ALFA', 29)).toBe('BRAVO');
    const r = gerarPreEscala([], militares, { mes: '2028-02', secao: '1ª SB', equipeDia1: 'ALFA' });
    expect(r.resumo.dias).toBe(29);
    expect(tem(r.novas, '100001-1', '2028-02-29', 'B')).toBe(true);
  });

  it('serviço e turno da remoção sem diferença de caixa', () => {
    const remocoes: Remocao[] = [{ mat: doDia12, dia: '2026-11-12', servico: 'PRONTO', turno: 'a' }];
    const r = gerarPreEscala([], militares, { ...op, remocoes });
    expect(tem(r.novas, doDia12, '2026-11-12', 'A')).toBe(false);
  });

  it('resumo separa vagas ocupadas de vagas removidas', () => {
    const remocoes: Remocao[] = [{ mat: doDia12, dia: '2026-11-12', servico: 'Pronto', turno: 'A' }];
    const existentes = [{ mat: '100001-1', dia: '2026-11-01', servico: 'Bioma', turno: 'A' }];
    const r = gerarPreEscala(existentes, militares, { ...op, remocoes });
    expect(r.resumo.puladas).toBe(1);
    expect(r.resumo.removidas).toBe(1);
  });
});

// 6.98.1: o tamanho do ciclo do Pronto é configuração (de 2 a 8; padrão 4)
describe('pré-escala com o ciclo de tamanho variável (6.98.1)', () => {
  const nomes = ['ALFA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO'];
  const doCiclo = (n: number) => nomes.slice(0, n).map((e, i) => militar(`100${i + 1}0${i + 1}-${i + 1}`, e));

  it('equipeDoDia com ciclo de 5 volta à primeira no sexto dia', () => {
    expect(equipeDoDia('ALFA', 5, 5)).toBe('ALFA');
    expect(equipeDoDia('ALFA', 4, 5)).toBe('ECHO');
  });

  it('gerarPreEscala com ciclo de 3 escala cada equipe a cada 3 dias', () => {
    const tres = doCiclo(3);
    const r = gerarPreEscala([], tres, { mes: '2026-11', secao: '1ª SB', equipeDia1: 'ALFA', tamanho: 3 });
    for (const m of tres) {
      const dias = new Set(r.novas.filter((n) => n.mat === m.mat).map((n) => n.dia));
      expect(dias.size).toBe(10);
      expect(r.novas.filter((n) => n.mat === m.mat && n.turno === 'A')).toHaveLength(10);
      expect(r.novas.filter((n) => n.mat === m.mat && n.turno === 'B')).toHaveLength(10);
    }
    expect(r.avisos).toEqual([]);
  });

  it('o ciclo de 5 escala a quinta equipe e avisa da equipe sem militares', () => {
    const quatro = doCiclo(4);
    const r = gerarPreEscala([], quatro, { mes: '2026-11', secao: '1ª SB', equipeDia1: 'ALFA', tamanho: 5 });
    expect(r.porEquipe.ECHO).toEqual({ militares: 0, dias: 6, alocacoes: 0 });
    expect(r.avisos).toContain('A equipe ECHO não tem militares do Pronto na seção "1ª SB"; nenhum serviço foi gerado para os dias dela.');
  });

  it('a equipe do dia 1 que não existe no ciclo do tamanho é recusada', () => {
    expect(() => gerarPreEscala([], doCiclo(4), { mes: '2026-11', secao: '1ª SB', equipeDia1: 'ECHO' })).toThrow('Equipe do dia 01 inválida: "ECHO".');
  });

  it('detectarEquipeInicial com ciclo de 5 acha a equipe do dia 1', () => {
    const cinco = doCiclo(5);
    // Pronto A gerado com o ciclo de 5 em outubro, com a ALFA no dia 1
    const outubro = gerarPreEscala([], cinco, { mes: '2026-10', secao: '1ª SB', equipeDia1: 'ALFA', tamanho: 5 });
    // 31 dias: o dia 31 é o índice 30, e 30 % 5 = 0 → ALFA; o dia 1 de novembro (índice 31) é da BRAVO
    const r = detectarEquipeInicial(outubro.novas, cinco, { mes: '2026-11', secao: '1ª SB', tamanho: 5 });
    expect(r.equipe).toBe('BRAVO');
    // com o tamanho padrão (4), a ECHO não existe no ciclo e o voto se perde
    expect(detectarEquipeInicial(outubro.novas, cinco, { mes: '2026-11', secao: '1ª SB' }).equipe).not.toBe('BRAVO');
  });

  it('cicloDe devolve os primeiros rótulos e recusa 1 e 9', () => {
    expect(cicloDe(4)).toEqual(['ALFA', 'BRAVO', 'CHARLIE', 'DELTA']);
    expect(cicloDe(8)).toEqual(['ALFA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL']);
    expect(() => cicloDe(1)).toThrow();
    expect(() => cicloDe(9)).toThrow();
    expect(() => cicloDe(4.5)).toThrow();
  });
});
