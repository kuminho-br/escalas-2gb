// O cenário fictício dos testes da enquete (6.122): o GB com a SB1 (Pronto) e a SEC-ADM (seção administrativa, Adm), e a FORA, de outro lugar.
import { entrarComo, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

export type CenarioDaEnquete = { ids: Record<string, string>; gente: Record<string, Pessoa>; militares: Record<string, string> };

type Lotacao = { posto: string; quadro: string; unidade: string; jornada: 'pronto' | 'adm'; deTeste?: boolean };

let seq = 0;

export async function unidadesDaEnquete(api: ApiDeTeste): Promise<CenarioDaEnquete> {
  const ids: Record<string, string> = {};
  const tipoDoGb = (await api.banco.query<{ tipo: string }>('select tipo from unidade where id = $1', [api.ids.gb])).rows[0]!.tipo;
  ids.GB = await inserir(api.banco, 'unidade', { tipo: tipoDoGb, sigla: 'GB', nome: 'Grupamento', mae_id: api.ids.raiz, desde: '2020-01-01' });
  ids.SB1 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SB1', nome: 'Seção um', mae_id: ids.GB, desde: '2020-01-01' });
  ids.SECADM = await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SEC-ADM', nome: 'Seção administrativa', mae_id: ids.GB, desde: '2020-01-01' });
  ids.FORA = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'FORA', nome: 'De fora', mae_id: api.ids.raiz, desde: '2020-01-01' });
  return { ids, gente: {}, militares: {} };
}

async function lotar(api: ApiDeTeste, c: CenarioDaEnquete, nome: string, militarId: string, d: Lotacao) {
  if (d.deTeste) await api.banco.query('update militar set de_teste = true where id = $1', [militarId]);
  const quadro = (await api.banco.query<{ id: string }>('select id from quadro where sigla = $1', [d.quadro])).rows[0]!.id;
  await inserir(api.banco, 'rastreio', { militar_id: militarId, unidade_id: c.ids[d.unidade], quadro_id: quadro, jornada: d.jornada, desde: '2020-01-01' });
  c.militares[nome] = militarId;
}

/** Uma pessoa fictícia com conta e sessão aberta. */
export async function pessoaDaEnquete(api: ApiDeTeste, c: CenarioDaEnquete, nome: string, d: Lotacao): Promise<Pessoa> {
  seq++;
  const p = await entrarComo(api, { matricula: `100${String(800 + seq)}-${seq % 10}`, nome, posto: d.posto });
  await lotar(api, c, nome, p.militarId, d);
  c.gente[nome] = p;
  return p;
}

/** Um militar fictício sem conta. */
export async function militarSemConta(api: ApiDeTeste, c: CenarioDaEnquete, nome: string, d: Lotacao): Promise<string> {
  seq++;
  const posto = (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [d.posto])).rows[0]!.id;
  const id = await inserir(api.banco, 'militar', { matricula: `100${String(800 + seq)}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome });
  await lotar(api, c, nome, id, d);
  return id;
}

export async function novaEnqueteDeTeste(api: ApiDeTeste, c: CenarioDaEnquete, titulo: string, extra: { deTeste?: boolean; oficiaisVotam?: boolean; abre?: string; fecha?: string } = {}) {
  const id = await inserir(api.banco, 'enquete', {
    titulo, unidade_id: c.ids.GB, abre_em: extra.abre ?? '2027-03-10T08:00:00-03:00', fecha_em: extra.fecha ?? '2027-03-17T18:00:00-03:00', de_teste: extra.deTeste ?? false, oficiais_votam: extra.oficiaisVotam ?? false, criada_por: api.usuarios.admin,
  });
  const op = await inserir(api.banco, 'enquete_categoria', { enquete_id: id, nome: 'Destaque operacional', ordem: 1, jornada: 'pronto', arte: 'operacional' });
  const adm = await inserir(api.banco, 'enquete_categoria', { enquete_id: id, nome: 'Destaque administrativo', ordem: 2, jornada: 'adm', arte: 'administrativo' });
  return { id, op, adm };
}
