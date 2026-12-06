import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { alcancesDe, CADASTRO, ehAdministrador, podeNoAssunto, temPapel } from '../src/acesso.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.93.1, Tarefa 1: o acesso é a soma da hierarquia e da competência. Dados fictícios (D7).
let api: ApiDeTeste;
const hoje = hojeRecife();
let sb2: string;
let da: string;
let divOp: string;
let sp: string;
let spFilha: string;
const p = {} as Record<'comum' | 'escSb2' | 'gestorRaiz' | 'escRaiz' | 'escSp' | 'escSpFilha', Pessoa>;
let militarSb1: string;
let militarSb2: string;
let militarGb: string;
let seq = 0;
const novoMilitar = (unidadeId: string) => {
  seq++;
  return criarMilitar(api, { matricula: `10072${seq}-${seq}`, email: `soma${seq}@bombeiros.pe.gov.br`, unidadeId });
};
const pode = (quem: string, alvo: { militarId: string } | { unidadeId: string }, assunto: 'peculio' | 'escalas' | 'instrucao' = 'peculio') => podeNoAssunto(api.banco, quem, assunto, alvo, hoje);
const competencia = (unidade: string, assunto: string, alcance: string, incluiAbaixo = true) =>
  inserir(api.banco, 'competencia', { unidade_id: unidade, assunto, alcance_unidade_id: alcance, inclui_abaixo: incluiAbaixo, desde: '2026-01-01' });
const sem = (id: string) => api.banco.query('delete from competencia where id = $1', [id]);

beforeAll(async () => {
  api = await montarApi();
  ({ da, divOp } = await divisoesDoGb(api));
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  // a Seção de Pessoal de teste (debaixo da DA) e uma filha dela
  sp = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPS', nome: 'Seção de Pessoal de teste', mae_id: da, desde: '2020-01-01' });
  spFilha = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPSF', nome: 'Filha da Seção de Pessoal de teste', mae_id: sp, desde: '2020-01-01' });
  p.comum = await entrarComo(api, { matricula: '100711-1', nome: 'COMUMX' });
  p.escSb2 = await entrarComo(api, { matricula: '100712-2', nome: 'ESCSB2', nivel: { papel: 'escalante', unidadeId: sb2 } });
  p.gestorRaiz = await entrarComo(api, { matricula: '100714-4', nome: 'GESTORRAIZ', nivel: { papel: 'gestor', unidadeId: api.ids.raiz } });
  p.escRaiz = await entrarComo(api, { matricula: '100715-5', nome: 'ESCRAIZ', nivel: { papel: 'escalante', unidadeId: api.ids.raiz } });
  p.escSp = await entrarComo(api, { matricula: '100716-6', nome: 'ESCSP', nivel: { papel: 'escalante', unidadeId: sp } });
  p.escSpFilha = await entrarComo(api, { matricula: '100717-7', nome: 'ESCSPF', nivel: { papel: 'escalante', unidadeId: spFilha } });
  militarSb1 = await novoMilitar(api.ids.secao);
  militarSb2 = await novoMilitar(sb2);
  militarGb = await novoMilitar(api.ids.gb);
});
afterAll(async () => {
  await api.fechar();
});

describe('a soma da hierarquia e da competência', () => {
  it('a hierarquia vale sem competência: o auxiliar da 1ª SB cuida do Pecúlio da 1ª SB, e só dela', async () => {
    expect((await api.banco.query('select 1 from competencia')).rows).toHaveLength(0);
    expect(await pode(api.usuarios.escalante, { militarId: militarSb1 })).toBe(true);
    expect(await pode(api.usuarios.escalante, { militarId: militarSb2 })).toBe(false);
    // a hierarquia vale em todos os assuntos
    for (const assunto of ['escalas', 'instrucao'] as const) expect(await pode(api.usuarios.escalante, { militarId: militarSb1 }, assunto), assunto).toBe(true);
    // o gestor do 2º GB cuida de tudo dele, e o da raiz, de tudo
    expect(await pode(api.usuarios.gestorGb, { militarId: militarSb2 })).toBe(true);
    expect(await pode(api.usuarios.gestorGb, { unidadeId: api.ids.raiz })).toBe(false);
    expect(await pode(p.gestorRaiz.usuarioId, { unidadeId: sb2 })).toBe(true);
  });

  it('as competências se somam: a SP, com Pecúlio sobre o 2º GB, cuida da 1ª e da 2ª SB, e o auxiliar da 1ª SB continua cuidando', async () => {
    const k = await competencia(sp, 'peculio', api.ids.gb);
    try {
      for (const militar of [militarSb1, militarSb2, militarGb]) expect(await pode(p.escSp.usuarioId, { militarId: militar }), militar).toBe(true);
      expect(await pode(api.usuarios.escalante, { militarId: militarSb1 })).toBe(true);
      // só o assunto da competência: a SP não ganha Escalas nem Instrução do 2º GB
      expect(await pode(p.escSp.usuarioId, { militarId: militarSb2 }, 'escalas')).toBe(false);
      expect(await pode(p.escSp.usuarioId, { militarId: militarSb2 }, 'instrucao')).toBe(false);
      // fora do 2º GB, não
      expect(await pode(p.escSp.usuarioId, { unidadeId: api.ids.raiz })).toBe(false);
    } finally {
      await sem(k);
    }
  });

  it('a competência vale para quem tem nível na unidade dela e nas de cima; quem só tem nível numa de baixo, não', async () => {
    const k = await competencia(spFilha, 'peculio', api.ids.gb);
    try {
      expect(await pode(p.escSpFilha.usuarioId, { militarId: militarSb2 })).toBe(true);
      expect(await pode(p.escSp.usuarioId, { militarId: militarSb2 })).toBe(true);
      expect(await pode(p.escSb2.usuarioId, { militarId: militarSb1 })).toBe(false);
      expect(await pode(p.comum.usuarioId, { militarId: militarSb1 })).toBe(false);
    } finally {
      await sem(k);
    }
    const daDeCima = await competencia(sp, 'peculio', api.ids.gb);
    try {
      expect(await pode(p.escSpFilha.usuarioId, { militarId: militarSb2 })).toBe(false);
    } finally {
      await sem(daDeCima);
    }
  });

  it('"só a unidade" não cobre as de baixo: a competência sobre o 2º GB sem as de baixo cobre os lotados direto nele', async () => {
    const k = await competencia(sp, 'peculio', api.ids.gb, false);
    try {
      expect(await pode(p.escSp.usuarioId, { militarId: militarGb })).toBe(true);
      expect(await pode(p.escSp.usuarioId, { unidadeId: api.ids.gb })).toBe(true);
      for (const militar of [militarSb1, militarSb2]) expect(await pode(p.escSp.usuarioId, { militarId: militar }), militar).toBe(false);
    } finally {
      await sem(k);
    }
  });

  it('duas competências do mesmo assunto, com alcances diferentes, somam os dois alcances', async () => {
    const um = await competencia(sp, 'peculio', api.ids.secao, false);
    const dois = await competencia(sp, 'peculio', sb2);
    try {
      expect(await pode(p.escSp.usuarioId, { militarId: militarSb1 })).toBe(true);
      expect(await pode(p.escSp.usuarioId, { militarId: militarSb2 })).toBe(true);
      expect(await pode(p.escSp.usuarioId, { militarId: militarGb })).toBe(false);
    } finally {
      await sem(um);
      await sem(dois);
    }
  });

  it('a competência que ainda não começou ou já acabou não vale; a de unidade extinta continua cobrindo quem está lotado nela', async () => {
    const futura = await inserir(api.banco, 'competencia', { unidade_id: sp, assunto: 'peculio', alcance_unidade_id: api.ids.gb, desde: '2999-01-01' });
    const velha = await inserir(api.banco, 'competencia', { unidade_id: sp, assunto: 'peculio', alcance_unidade_id: api.ids.gb, desde: '2020-01-01', ate: '2020-12-31' });
    try {
      expect(await pode(p.escSp.usuarioId, { militarId: militarSb1 })).toBe(false);
    } finally {
      await sem(futura);
      await sem(velha);
    }
    const extinta = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SBXT', nome: 'Seção extinta de teste', mae_id: api.ids.gb, desde: '2018-01-01', ate: '2019-12-31' });
    const lotadoNela = await novoMilitar(extinta);
    const k = await competencia(sp, 'peculio', extinta);
    try {
      expect(await pode(p.escSp.usuarioId, { militarId: lotadoNela })).toBe(true);
    } finally {
      await sem(k);
    }
  });

  it('o militar sem lotação, ou que não existe, só o administrador cuida', async () => {
    const k = await competencia(sp, 'peculio', api.ids.gb);
    try {
      expect(await pode(api.usuarios.admin, { militarId: p.comum.militarId })).toBe(true);
      expect(await pode(p.escSp.usuarioId, { militarId: p.comum.militarId })).toBe(false);
      expect(await pode(api.usuarios.gestorGb, { militarId: p.comum.militarId })).toBe(false);
      expect(await pode(api.usuarios.admin, { militarId: '00000000-0000-4000-8000-000000000000' })).toBe(true);
      expect(await pode(api.usuarios.gestorGb, { militarId: '00000000-0000-4000-8000-000000000000' })).toBe(false);
    } finally {
      await sem(k);
    }
  });

  it('alcancesDe traz a hierarquia e as competências, sem repetir', async () => {
    const k = await competencia(sp, 'peculio', api.ids.gb);
    try {
      const doSp = await alcancesDe(api.banco, p.escSp.usuarioId, 'peculio', hoje);
      expect(doSp).toEqual(expect.arrayContaining([{ unidadeId: sp, incluiAbaixo: true, origem: 'hierarquia' }, { unidadeId: api.ids.gb, incluiAbaixo: true, origem: 'competencia' }]));
      expect(doSp).toHaveLength(2);
      // o assunto sem competência só tem a hierarquia
      expect(await alcancesDe(api.banco, p.escSp.usuarioId, 'escalas', hoje)).toEqual([{ unidadeId: sp, incluiAbaixo: true, origem: 'hierarquia' }]);
      expect(await alcancesDe(api.banco, p.comum.usuarioId, 'peculio', hoje)).toEqual([]);
      // a competência de baixo chega uma vez só a quem tem nível nas duas pontas (nela e na de cima); quem só está abaixo da dona não a recebe
      expect((await alcancesDe(api.banco, p.escSpFilha.usuarioId, 'peculio', hoje)).filter((a) => a.origem === 'competencia')).toEqual([]);
    } finally {
      await sem(k);
    }
    const daFilha = await competencia(spFilha, 'peculio', api.ids.gb);
    const segundo = await inserir(api.banco, 'papel_usuario', { usuario_id: p.escSpFilha.usuarioId, unidade_id: sp, papel: 'escalante', desde: '2026-01-01' });
    try {
      const alcances = await alcancesDe(api.banco, p.escSpFilha.usuarioId, 'peculio', hoje);
      expect(alcances.filter((a) => a.origem === 'competencia')).toHaveLength(1);
    } finally {
      await api.banco.query('delete from papel_usuario where id = $1', [segundo]);
      await sem(daFilha);
    }
  });

  it('ninguém perde acesso em relação à 6.93: tudo o que o nível dava (a hierarquia da carga) segue dando, nos perfis do Laboratório e na tabela de casos', async () => {
    const pessoas: [string, string][] = [
      ['administrador', api.usuarios.admin], ['gestor do 2º GB', api.usuarios.gestorGb], ['escalante da 1ª SB', api.usuarios.escalante], ['sem nível', api.usuarios.semPapel],
      ['sem nível (b)', p.comum.usuarioId], ['escalante da 2ª SB', p.escSb2.usuarioId], ['gestor da raiz', p.gestorRaiz.usuarioId], ['escalante da raiz', p.escRaiz.usuarioId],
    ];
    const unidades = [api.ids.raiz, api.ids.gb, api.ids.secao, sb2, da, divOp];
    for (const [nome, usuarioId] of pessoas) {
      for (const unidadeId of unidades) {
        // a regra da 6.93 com a carga da raiz: o administrador, ou o nível (qualquer) na unidade ou acima dela
        const antes = (await ehAdministrador(api.banco, usuarioId, hoje)) || (await temPapel(api.banco, usuarioId, unidadeId, CADASTRO, hoje));
        for (const assunto of ['peculio', 'escalas', 'instrucao'] as const) {
          const agora = await pode(usuarioId, { unidadeId }, assunto);
          if (antes) expect(agora, `${nome} em ${unidadeId}, ${assunto}`).toBe(true);
          // e sem nenhuma competência cadastrada, a soma é exatamente a hierarquia: nada além do que o nível dá
          expect(agora, `${nome} em ${unidadeId}, ${assunto} (sem competência)`).toBe(antes);
        }
      }
    }
  });
});

// 6.104: o poder da competência sobe na hierarquia e não desce. Árvore: 2º GB → DivOp → 1ª SB → (uma unidade abaixo) e DivOp → 2ª SB; a DA ao lado. A competência Escalas é da 1ª SB, sobre a DA.
describe('o poder da competência sobe e não desce', () => {
  let abaixo: string;
  let k: string;
  const q = {} as Record<'gestorDivOp' | 'escAbaixo', Pessoa>;
  const daSb1 = (ate: string | null = null) => inserir(api.banco, 'competencia', { unidade_id: api.ids.secao, assunto: 'escalas', alcance_unidade_id: da, inclui_abaixo: true, desde: '2026-01-01', ate });
  const naDa = (usuarioId: string) => podeNoAssunto(api.banco, usuarioId, 'escalas', { unidadeId: da }, hoje);

  beforeAll(async () => {
    await api.banco.query('update unidade set mae_id = $2 where id = any($1::uuid[])', [[api.ids.secao, sb2], divOp]);
    abaixo = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPA', nome: 'Unidade abaixo da 1ª SB de teste', mae_id: api.ids.secao, desde: '2020-01-01' });
    q.gestorDivOp = await entrarComo(api, { matricula: '100718-8', nome: 'GESTORDIVOP', nivel: { papel: 'gestor', unidadeId: divOp } });
    q.escAbaixo = await entrarComo(api, { matricula: '100719-9', nome: 'ESCABAIXO', nivel: { papel: 'escalante', unidadeId: abaixo } });
    k = await daSb1();
  });
  afterAll(async () => {
    await sem(k);
  });

  it('o poder da competência sobe: quem tem nível na dona, na DivOp ou no 2º GB pode em Escalas sobre a DA', async () => {
    for (const pessoa of [api.usuarios.escalante, q.gestorDivOp.usuarioId, api.usuarios.gestorGb]) expect(await naDa(pessoa), pessoa).toBe(true);
  });

  it('o poder não desce nem vai para a irmã: quem tem nível só abaixo da 1ª SB ou na 2ª SB não pode em Escalas sobre a DA', async () => {
    for (const pessoa of [q.escAbaixo.usuarioId, p.escSb2.usuarioId]) expect(await naDa(pessoa), pessoa).toBe(false);
  });

  it('a competência encerrada não sobe', async () => {
    await sem(k);
    k = await daSb1('2026-01-02');
    try {
      expect(await naDa(q.gestorDivOp.usuarioId)).toBe(false);
      expect(await naDa(api.usuarios.escalante)).toBe(false);
    } finally {
      await sem(k);
      k = await daSb1();
    }
  });

  it('alcancesDe traz a DA como competência para o gestor da DivOp e nada para o auxiliar abaixo da 1ª SB', async () => {
    expect(await alcancesDe(api.banco, q.gestorDivOp.usuarioId, 'escalas', hoje)).toContainEqual({ unidadeId: da, incluiAbaixo: true, origem: 'competencia' });
    expect((await alcancesDe(api.banco, q.escAbaixo.usuarioId, 'escalas', hoje)).some((a) => a.unidadeId === da)).toBe(false);
  });
});
