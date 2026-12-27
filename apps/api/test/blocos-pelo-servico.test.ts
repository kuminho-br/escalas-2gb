import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { blocosDaSecao } from '../src/voluntariado/leitura.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

// 6.307.2: os blocos do dia do voluntariado cortam pelos serviços das escalas, pelo id (a 6.242 reconhecia o serviço fixo pelo nome, na cadeia da unidade: as fusões da 6.301 deixaram um serviço só para cada
// fixo). O caso do piloto (2º GB): a escala Ordinário é do CBMPE e leva o JES do CBMPE; a Operações do 2º GB tem o PE Seguro; o JES da DInter/1, de mesmo nome e de outros horários, não corta nada que não
// esteja numa escala. Dados fictícios (D7).
let api: ApiDeTeste;
let dinter: string;
let sb8: string;
let jesRaiz: string;
let jesDinter: string;
let peSeguro: string;
let ordinario: string;
const MES = '2027-01';
const MIN = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const servico = (unidadeId: string, nome: string, tipo: string, considera = true) => inserir(api.banco, 'servico', { unidade_id: unidadeId, nome, tipo, cor: '#6E56A8', considera_voluntariado: considera });
const turnos = async (servicoId: string, ...faixas: [string, string][]) => {
  for (const [i, [inicio, fim]] of faixas.entries()) await inserir(api.banco, 'turno', { servico_id: servicoId, letra: 'ABCD'[i]!, inicio, fim });
};
const escala = async (unidadeId: string, nome: string, ...servicos: string[]) => {
  const id = await inserir(api.banco, 'escala', { unidade_id: unidadeId, nome, titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
  for (const [i, s] of servicos.entries()) await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, $3)', [id, s, i + 1]);
  return id;
};
const removerEscala = async (id: string) => {
  await api.banco.query('delete from escala_servico where escala_id = $1', [id]);
  await api.banco.query('delete from escala where id = $1', [id]);
};
const removerServico = async (id: string) => {
  await api.banco.query('delete from turno where servico_id = $1', [id]);
  await api.banco.query('delete from servico where id = $1', [id]);
};
/** Os blocos do dia da unidade, em minutos, do começo ao fim. */
const blocos = async (unidade: string) => (await blocosDaSecao(api.banco, unidade, MES)).map((b) => [b.inicio, b.fim]);
const DIA_TODO = [[0, 1440]];

beforeAll(async () => {
  api = await montarApi();
  // só as escalas deste arquivo contam
  await api.banco.query('update escala set ativa = false');
  dinter = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DInter/1'")).rows[0]!.id;
  sb8 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção fictícia', mae_id: api.ids.gb, desde: '2026-01-01' });
  jesRaiz = await servico(api.ids.raiz, 'JES', 'pjes');
  await turnos(jesRaiz, ['08:00', '20:00'], ['20:00', '08:00']);
  jesDinter = await servico(dinter, 'JES', 'pjes');
  await turnos(jesDinter, ['10:00', '14:00']);
  peSeguro = await servico(api.ids.gb, 'PE Seguro', 'pjes');
  await turnos(peSeguro, ['06:00', '18:00']);
  // o Ordinário é do CBMPE e leva o JES do CBMPE; a Operações do 2º GB leva o PE Seguro
  ordinario = await escala(api.ids.raiz, 'Ordinário 6.242', jesRaiz);
  await escala(api.ids.gb, 'Operações 6.242', peSeguro);
});
afterAll(async () => {
  await api.fechar();
});

describe('os blocos pelo serviço da escala (6.307.2)', () => {
  it('o caso do usuário: no 2º GB o JES do Ordinário (o do CBMPE) corta junto com o PE Seguro; no CBMPE os blocos ficam como eram', async () => {
    // 2º GB: o PE Seguro corta em 06 e 18; o JES, em 08 e 20
    expect(await blocos(api.ids.gb)).toEqual([[0, MIN('06:00')], [MIN('06:00'), MIN('08:00')], [MIN('08:00'), MIN('18:00')], [MIN('18:00'), MIN('20:00')], [MIN('20:00'), 1440]]);
    // CBMPE: só enxerga o JES dele (o PE Seguro é do 2º GB)
    expect(await blocos(api.ids.raiz)).toEqual([[0, MIN('08:00')], [MIN('08:00'), MIN('20:00')], [MIN('20:00'), 1440]]);
  });

  it('o JES de mesmo nome em outra unidade (o da DInter/1, de outros horários, fora de escala) não corta: o nome não junta serviços', async () => {
    const c = new Set((await blocos(api.ids.gb)).flat());
    expect([c.has(MIN('10:00')), c.has(MIN('14:00'))]).toEqual([false, false]);
  });

  it('a marca "Entra nos blocos" desligada para o Ordinário no 2º GB tira o JES dos blocos de lá (a marca continua valendo igual)', async () => {
    await api.banco.query('insert into marca_de_blocos (escala_id, unidade_id, monta) values ($1, $2, false)', [ordinario, api.ids.gb]);
    try {
      expect(await blocos(api.ids.gb)).toEqual([[0, MIN('06:00')], [MIN('06:00'), MIN('18:00')], [MIN('18:00'), 1440]]);
      // o CBMPE, sem marca própria, segue a da dona (ligada)
      expect(await blocos(api.ids.raiz)).toEqual([[0, MIN('08:00')], [MIN('08:00'), MIN('20:00')], [MIN('20:00'), 1440]]);
    } finally {
      await api.banco.query('delete from marca_de_blocos where escala_id = $1', [ordinario]);
    }
  });

  it('o JES próprio da seção só corta se estiver numa escala dela: então corta pelos horários dele, junto com o do Ordinário', async () => {
    const jesSecao = await servico(api.ids.secao, 'JES', 'pjes');
    await turnos(jesSecao, ['09:00', '15:00']);
    try {
      // fora de escala, a seção segue cortada só pelo JES do Ordinário
      const antes = new Set((await blocos(api.ids.secao)).flat().filter((m) => m > 0 && m < 1440));
      expect([antes.has(MIN('08:00')), antes.has(MIN('20:00')), antes.has(MIN('09:00')), antes.has(MIN('15:00'))]).toEqual([true, true, false, false]);
      const propria = await escala(api.ids.secao, 'Seção 6.307.2', jesSecao);
      try {
        const c = new Set((await blocos(api.ids.secao)).flat().filter((m) => m > 0 && m < 1440));
        expect([c.has(MIN('09:00')), c.has(MIN('15:00')), c.has(MIN('08:00')), c.has(MIN('20:00'))]).toEqual([true, true, true, true]);
        // o JES da seção nunca corta o 2º GB, que está acima
        expect(await blocos(api.ids.gb)).toEqual([[0, MIN('06:00')], [MIN('06:00'), MIN('08:00')], [MIN('08:00'), MIN('18:00')], [MIN('18:00'), MIN('20:00')], [MIN('20:00'), 1440]]);
      } finally {
        await removerEscala(propria);
      }
    } finally {
      await removerServico(jesSecao);
    }
  });

  it('outro ramo nunca entra: o JES da 8ª SB (irmã da 1ª SB), na escala dela, não corta o 2º GB nem a 1ª SB', async () => {
    const jesOutro = await servico(sb8, 'JES', 'pjes');
    await turnos(jesOutro, ['11:00', '13:00']);
    const dela = await escala(sb8, 'Oitava 6.307.2', jesOutro);
    try {
      for (const u of [api.ids.gb, api.ids.secao]) {
        const c = new Set((await blocos(u)).flat());
        expect([c.has(MIN('11:00')), c.has(MIN('13:00'))], u).toEqual([false, false]);
      }
      // e a 8ª SB corta pelo dela
      const naOitava = new Set((await blocos(sb8)).flat());
      expect([naOitava.has(MIN('11:00')), naOitava.has(MIN('13:00'))]).toEqual([true, true]);
    } finally {
      await removerEscala(dela);
      await removerServico(jesOutro);
    }
  });

  it('"Considera o voluntariado" vem do serviço da escala: desligada no JES do Ordinário, ele não corta o 2º GB nem o CBMPE', async () => {
    await api.banco.query('update servico set considera_voluntariado = false where id = $1', [jesRaiz]);
    try {
      expect(await blocos(api.ids.gb)).toEqual([[0, MIN('06:00')], [MIN('06:00'), MIN('18:00')], [MIN('18:00'), 1440]]);
      expect(await blocos(api.ids.raiz)).toEqual(DIA_TODO);
    } finally {
      await api.banco.query('update servico set considera_voluntariado = true where id = $1', [jesRaiz]);
    }
  });

  it('sem nenhum serviço que corte, o dia é um bloco só', async () => {
    await api.banco.query('update escala set ativa = false');
    try {
      expect(await blocos(api.ids.gb)).toEqual(DIA_TODO);
    } finally {
      await api.banco.query("update escala set ativa = true where nome like '%6.242'");
    }
  });
});
