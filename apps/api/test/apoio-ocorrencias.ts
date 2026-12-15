import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

// 6.210.1: a escala fictícia das ocorrências. A 1ª SB tem um serviço de 24h (08h às 08h) no dia 10/03/2027: o DESP é o despachante escalado, o CHEFE e o AUX estão no ABT, o SOCORRO chefia a UR, e o
// FOLGA e o NADA não estão escalados. Dados fictícios (D7).
export const DIA = '2027-03-10';

export type CenarioDeOcorrencias = {
  api: ApiDeTeste;
  p: Record<'desp' | 'chefe' | 'aux' | 'socorro' | 'folga' | 'nada', Pessoa>;
  ids: Record<'sb' | 'natureza' | 'grupo' | 'subgrupo' | 'subArea' | 'funcaoDesp' | 'funcaoChefe' | 'funcaoAux' | 'abt' | 'ur' | 'apoio' | 'servico' | 'turno' | 'escala', string>;
  motivo: (nome: string) => Promise<string>;
  /** Escala o militar na guarnição e função no dia do cenário. */
  alocar: (quem: keyof CenarioDeOcorrencias['p'], funcaoId: string, guarnicaoId: string, data?: string) => Promise<string>;
};

export async function cenarioDeOcorrencias(): Promise<CenarioDeOcorrencias> {
  const api = await montarApi();
  const ids = {} as CenarioDeOcorrencias['ids'];
  ids.sb = api.ids.secao;
  ids.natureza = await inserir(api.banco, 'ocorrencia_natureza', { nome: 'Incêndio', ordem_no_mapa: 1 });
  ids.grupo = await inserir(api.banco, 'ocorrencia_grupo', { natureza_id: ids.natureza, nome: 'Em vegetação' });
  ids.subgrupo = await inserir(api.banco, 'ocorrencia_subgrupo', { grupo_id: ids.grupo, nome: 'Em terreno baldio' });
  ids.subArea = await inserir(api.banco, 'ocorrencia_subgrupo', { grupo_id: ids.grupo, nome: 'Em mata', pede_area: true });
  await inserir(api.banco, 'municipio', { codigo_ibge: '2600001', nome: 'Vila Fictícia' });
  await inserir(api.banco, 'ocorrencia_area_de_atendimento', { codigo_ibge: '2600001', unidade_id: ids.sb });
  ids.funcaoDesp = await inserir(api.banco, 'funcao', { unidade_id: ids.sb, nome: 'Despachante 1', despacha_ocorrencias: true });
  ids.funcaoChefe = await inserir(api.banco, 'funcao', { unidade_id: ids.sb, nome: 'Chefe', chefe_da_guarnicao: true });
  ids.funcaoAux = await inserir(api.banco, 'funcao', { unidade_id: ids.sb, nome: 'Auxiliar' });
  for (const [chave, nome] of [['abt', 'ABT'], ['ur', 'UR'], ['apoio', 'Apoio']] as const) {
    ids[chave] = await inserir(api.banco, 'guarnicao', { unidade_id: ids.sb, nome });
    await inserir(api.banco, 'guarnicao_versao', { guarnicao_id: ids[chave], vigencia_desde: '2027-01-01', viatura: `${nome}-01`, tipo_viatura: nome, telefone_funcional: '(81) 90000-0000' });
  }
  ids.servico = await inserir(api.banco, 'servico', { unidade_id: ids.sb, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  ids.turno = await inserir(api.banco, 'turno', { servico_id: ids.servico, letra: 'A', inicio: '08:00', fim: '08:00' });
  ids.escala = await inserir(api.banco, 'escala', { unidade_id: ids.sb, nome: 'Ordinário', titulo: 'Ordinário', militares_doc: 'todos', dias_doc: 'todos' });
  await inserir(api.banco, 'escala_servico', { escala_id: ids.escala, servico_id: ids.servico, ordem: 1 }, 'escala_id');

  const p = {} as CenarioDeOcorrencias['p'];
  for (const [chave, matricula] of [['desp', '100960-1'], ['chefe', '100961-2'], ['aux', '100962-3'], ['socorro', '100967-8'], ['folga', '100963-4'], ['nada', '100965-6']] as const) {
    p[chave] = await entrarComo(api, { matricula, nome: chave.toUpperCase() });
  }
  const alocar: CenarioDeOcorrencias['alocar'] = (quem, funcaoId, guarnicaoId, data = DIA) =>
    inserir(api.banco, 'alocacao', { militar_id: p[quem].militarId, escala_id: ids.escala, servico_id: ids.servico, turno_id: ids.turno, data, funcao_id: funcaoId, guarnicao_id: guarnicaoId, origem: 'manual' });
  await alocar('desp', ids.funcaoDesp, ids.apoio);
  await alocar('chefe', ids.funcaoChefe, ids.abt);
  await alocar('aux', ids.funcaoAux, ids.abt);
  await alocar('socorro', ids.funcaoChefe, ids.ur);
  return {
    api, p, ids, alocar,
    motivo: async (nome) => (await api.banco.query<{ id: string }>('select id from ocorrencia_motivo where nome = $1', [nome])).rows[0]!.id,
  };
}
