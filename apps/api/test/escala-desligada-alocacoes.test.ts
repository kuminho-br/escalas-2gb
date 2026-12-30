import type { GuarnicaoNoEfetivo } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gravarVinculos } from '../src/cadastros/escalas.ts';
import { montarEfetivoDoDia } from '../src/efetivo/efetivo-do-dia.ts';
import { montarGradeDoMes } from '../src/grade/grade.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje('2026-12-17');

// 6.322, Tarefa 2: o que já foi alocado na escala que a unidade desligou continua aparecendo (na Grade e no Efetivo do dia) até ser removido; a Grade não oferece mais a escala desligada. Cenário
// fictício (D7): o "Ordinário CBMPE" (do CBMPE) e o "Ordinário 1ª SB" (da própria 1ª SB) levam o mesmo serviço; a "Guarnição Comum" está nos dois, e a "Guarnição Só CBMPE", só no do CBMPE.
const MES = '2026-12';
const DIA = `${MES}-20`;
let api: ApiDeTeste;
let ordCbmpe: string;
let ordSb: string;
let gestorSb: Pessoa;
let comum: string;
let soCbmpe: string;
let militarComum: string;
let militarSoCbmpe: string;
let militarLivre: string; // sem serviço no dia: é quem tem opções no "Adicionar serviço neste dia"
let alocacaoComum: string;
let alocacaoSoCbmpe: string;
const desligar = () => gestorSb.pedir('POST', `/api/unidades/${api.ids.secao}/escalas/${ordCbmpe}/desligar`, { aPartirDe: MES });

async function militar(matricula: string, nome: string) {
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: sd, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: await equipePadrao(api.banco, 'Alfa'), jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  return id;
}

beforeAll(async () => {
  api = await montarApi();
  // só as escalas deste arquivo contam
  await api.banco.query('update escala set ativa = false');
  gestorSb = await entrarComo(api, { matricula: '100322-3', nome: 'GESTORSB322B', nivel: { papel: 'gestor', unidadeId: api.ids.secao } });
  const funcao = await inserir(api.banco, 'funcao', { unidade_id: api.ids.raiz, nome: 'Chefe T322B' });
  const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.raiz, nome: 'Pronto T322B', tipo: 'ordinario', cor: '#2F8F5B' });
  const turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
  const escala = async (unidadeId: string, nome: string) => {
    const id = await inserir(api.banco, 'escala', { unidade_id: unidadeId, nome, titulo: nome.toUpperCase(), militares_doc: 'todos', dias_doc: 'todos' });
    await inserir(api.banco, 'escala_servico', { escala_id: id, servico_id: servico, ordem: 1 }, 'escala_id');
    return id;
  };
  ordCbmpe = await escala(api.ids.raiz, 'Ordinário CBMPE');
  ordSb = await escala(api.ids.secao, 'Ordinário 1ª SB');
  const guarnicao = async (nome: string) => {
    const g = await inserir(api.banco, 'guarnicao', { unidade_id: api.ids.raiz, nome });
    const versao = await inserir(api.banco, 'guarnicao_versao', { guarnicao_id: g, vigencia_desde: `${MES}-01`, ativa: true, prioridade: 1 });
    await inserir(api.banco, 'composicao', { guarnicao_versao_id: versao, funcao_id: funcao, minimo: 1, maximo: 1 });
    return g;
  };
  comum = await guarnicao('Guarnição Comum T322');
  soCbmpe = await guarnicao('Guarnição Só CBMPE T322');
  await gravarVinculos(api.banco, ordCbmpe, MES, [{ guarnicaoId: comum, inicio: '08:00', fim: '20:00' }, { guarnicaoId: soCbmpe, inicio: '08:00', fim: '20:00' }]);
  await gravarVinculos(api.banco, ordSb, MES, [{ guarnicaoId: comum, inicio: '08:00', fim: '20:00' }]);
  militarComum = await militar('311322-1', 'FICCOMUM');
  militarSoCbmpe = await militar('311322-2', 'FICSOCBMPE');
  militarLivre = await militar('311322-3', 'FICLIVRE');
  const alocar = (militarId: string, guarnicaoId: string) => inserir(api.banco, 'alocacao', { militar_id: militarId, unidade_id: api.ids.secao, escala_id: ordCbmpe, servico_id: servico, turno_id: turno, data: DIA, guarnicao_id: guarnicaoId, funcao_id: funcao, origem: 'manual' });
  alocacaoComum = await alocar(militarComum, comum);
  alocacaoSoCbmpe = await alocar(militarSoCbmpe, soCbmpe);
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

const efetivo = async () => (await montarEfetivoDoDia(api.banco, api.ids.secao, DIA)).guarnicoes;
const ocupantes = (g: GuarnicaoNoEfetivo | undefined) => (g?.funcoes ?? []).flatMap((f) => f.linhas.flat()).flatMap((t) => (t.ocupante ? [t.ocupante.nomeGuerra] : []));
const daGrade = async (militarId: string) => {
  const grade = await montarGradeDoMes(api.banco, api.ids.secao, MES);
  return grade.grupos.flatMap((g) => g.linhas).find((l) => l.militarId === militarId)?.dias[DIA] ?? [];
};
const painel = async (militarId: string) => (await (await api.pedir('admin', 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}/militares/${militarId}/dias/${DIA}`)).json()) as { servicos: { alocacaoId: string }[]; opcoes: { escalaId: string | null }[] };

describe('6.322: o que já foi alocado na escala desligada continua aparecendo até ser removido', () => {
  it('antes de desligar: as duas alocações estão na Grade e no Efetivo do dia, e a Grade oferece a escala do CBMPE', async () => {
    expect((await daGrade(militarComum)).map((b) => b.alocacaoId)).toEqual([alocacaoComum]);
    expect(ocupantes((await efetivo()).find((g) => g.guarnicaoId === comum))).toEqual(['FICCOMUM']);
    expect(ocupantes((await efetivo()).find((g) => g.guarnicaoId === soCbmpe))).toEqual(['FICSOCBMPE']);
    expect((await painel(militarLivre)).opcoes.map((o) => o.escalaId)).toEqual(expect.arrayContaining([ordCbmpe, ordSb]));
  });

  it('a alocação feita antes de desligar continua na linha da Grade do militar, e no painel do dia dele', async () => {
    expect((await desligar()).status).toBe(200);
    const blocos = await daGrade(militarComum);
    expect(blocos.map((b) => b.alocacaoId)).toEqual([alocacaoComum]);
    expect(blocos[0]).toMatchObject({ servico: { nome: 'Pronto T322B' }, letra: 'A', inicio: '08:00', fim: '20:00' });
    expect((await painel(militarSoCbmpe)).servicos.map((s) => s.alocacaoId)).toEqual([alocacaoSoCbmpe]);
  });

  it('a alocação continua no Efetivo do dia: com a guarnição também na escala da 1ª SB e com a guarnição que só existe na escala desligada', async () => {
    const guarnicoes = await efetivo();
    expect(ocupantes(guarnicoes.find((g) => g.guarnicaoId === comum))).toEqual(['FICCOMUM']);
    const soDaDesligada = guarnicoes.find((g) => g.guarnicaoId === soCbmpe);
    expect(soDaDesligada).toBeDefined();
    expect(ocupantes(soDaDesligada)).toEqual(['FICSOCBMPE']);
    expect(soDaDesligada!.alocados).toBe(1);
  });

  it('o "Adicionar serviço neste dia" da Grade não oferece mais a escala desligada, e oferece a da própria 1ª SB', async () => {
    const opcoes = (await painel(militarLivre)).opcoes.map((o) => o.escalaId);
    expect(opcoes).not.toContain(ordCbmpe);
    expect(opcoes).toContain(ordSb);
  });

  it('remover a alocação pela Grade a tira de tudo: a linha do militar e o Efetivo do dia', async () => {
    expect((await api.pedir('admin', 'DELETE', `/api/alocacoes/${alocacaoSoCbmpe}`)).status).toBe(200);
    expect(await daGrade(militarSoCbmpe)).toEqual([]);
    expect(ocupantes((await efetivo()).find((g) => g.guarnicaoId === soCbmpe))).toEqual([]);
    // a outra continua até ser removida também
    expect((await daGrade(militarComum)).map((b) => b.alocacaoId)).toEqual([alocacaoComum]);
    expect((await api.pedir('admin', 'DELETE', `/api/alocacoes/${alocacaoComum}`)).status).toBe(200);
    expect(await daGrade(militarComum)).toEqual([]);
    expect(ocupantes((await efetivo()).find((g) => g.guarnicaoId === comum))).toEqual([]);
  });
});
