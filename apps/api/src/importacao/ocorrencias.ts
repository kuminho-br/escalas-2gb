// As duas planilhas das ocorrências (6.210.1), do administrador: a classificação (NATUREZA, GRUPO, SUBGRUPO, PEDE_AREA) e os municípios (CODIGO_IBGE, MUNICIPIO). Só acrescentam e corrigem: nada se apaga.
import { type ItemPrevia, type ProblemaImportacao } from 'contratos';
import { normalizar } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { coluna, type Aba } from './planilha.ts';
import type { ColunaModelo, Importador } from './tipos.ts';

/** As colunas achadas na aba, ou o problema de cada uma que falta. */
function achar<K extends string>(aba: Aba, nomeDaAba: string, colunas: Record<K, ColunaModelo>): { c: Record<K, number>; faltam: ProblemaImportacao[] } {
  const c = {} as Record<K, number>;
  const faltam: ProblemaImportacao[] = [];
  for (const [k, v] of Object.entries(colunas) as [K, ColunaModelo][]) {
    c[k] = coluna(aba, v.rotulo);
    if (c[k] < 0 && v.obrigatoria) faltam.push({ aba: nomeDaAba, linha: 1, mensagem: `Falta a coluna ${v.rotulo}.`, solucao: 'Use o modelo desta tela.' });
  }
  return { c, faltam };
}
const celula = (celulas: string[], i: number) => (i < 0 ? '' : (celulas[i] ?? '').trim());

// ---- a classificação ----
const ABA_DA_CLASSIFICACAO = 'CLASSIFICACAO';
const DA_CLASSIFICACAO = {
  natureza: { rotulo: 'NATUREZA', obrigatoria: true, ajuda: 'O primeiro nível (ex.: Incêndio).' },
  grupo: { rotulo: 'GRUPO', obrigatoria: true, ajuda: 'O segundo nível. Pode ficar vazio se a linha só cria a natureza.' },
  subgrupo: { rotulo: 'SUBGRUPO', obrigatoria: true, ajuda: 'O terceiro nível. Precisa do grupo na mesma linha.' },
  pedeArea: { rotulo: 'PEDE_AREA', obrigatoria: false, ajuda: 'SIM no subgrupo de incêndio em vegetação: ao finalizar, pede a área atingida.', opcoes: ['SIM', 'NÃO'] },
} satisfies Record<string, ColunaModelo>;

/** Um item dos três níveis: o id do banco, ou nulo no que ainda vai ser criado. `pai` é a chave do nível de cima. */
type Item = { id: string | null; nome: string; pai: string | null };
type PlanoDaClassificacao = { naturezas: [string, Item][]; grupos: [string, Item][]; subgrupos: [string, Item & { pedeArea: boolean }][]; areas: { id: string; pedeArea: boolean }[]; ids: Map<string, string> };

async function oQueHa(tx: Consulta) {
  const naturezas = new Map<string, Item>();
  const grupos = new Map<string, Item>();
  const subgrupos = new Map<string, Item & { pedeArea: boolean }>();
  const chaveDe = new Map<string, string>();
  for (const n of (await tx.query<{ id: string; nome: string }>('select id, nome from ocorrencia_natureza')).rows) {
    const k = normalizar(n.nome);
    naturezas.set(k, { id: n.id, nome: n.nome, pai: null });
    chaveDe.set(n.id, k);
  }
  for (const g of (await tx.query<{ id: string; natureza_id: string; nome: string }>('select id, natureza_id, nome from ocorrencia_grupo')).rows) {
    const pai = chaveDe.get(g.natureza_id)!;
    const k = `${pai}>${normalizar(g.nome)}`;
    grupos.set(k, { id: g.id, nome: g.nome, pai });
    chaveDe.set(g.id, k);
  }
  for (const s of (await tx.query<{ id: string; grupo_id: string; nome: string; pede_area: boolean }>('select id, grupo_id, nome, pede_area from ocorrencia_subgrupo')).rows) {
    const pai = chaveDe.get(s.grupo_id)!;
    subgrupos.set(`${pai}>${normalizar(s.nome)}`, { id: s.id, nome: s.nome, pai, pedeArea: s.pede_area });
  }
  return { naturezas, grupos, subgrupos };
}

export const importadorDaClassificacao: Importador<PlanoDaClassificacao> = {
  abas: [ABA_DA_CLASSIFICACAO],
  papeis: ['administrador'],
  modelo: { semSandbox: true, abas: [{ nome: ABA_DA_CLASSIFICACAO, colunas: Object.values(DA_CLASSIFICACAO) }] },

  async planejar(abas, { tx }) {
    const aba = abas[ABA_DA_CLASSIFICACAO]!;
    const plano: PlanoDaClassificacao = { naturezas: [], grupos: [], subgrupos: [], areas: [], ids: new Map() };
    const novos: ItemPrevia[] = [];
    const alterados: ItemPrevia[] = [];
    const { c, faltam: problemas } = achar(aba, ABA_DA_CLASSIFICACAO, DA_CLASSIFICACAO);
    if (problemas.length) return { previa: { novos, alterados, iguais: 0, problemas, avisos: [] }, plano };
    const ha = await oQueHa(tx);
    let iguais = 0;
    for (const l of aba.linhas) {
      const [natureza, grupo, subgrupo] = [celula(l.celulas, c.natureza), celula(l.celulas, c.grupo), celula(l.celulas, c.subgrupo)];
      const area = normalizar(celula(l.celulas, c.pedeArea));
      const problema = (mensagem: string, solucao: string) => problemas.push({ aba: ABA_DA_CLASSIFICACAO, linha: l.linha, mensagem, solucao });
      if (!natureza) { problema('Linha sem natureza.', 'Preencha a coluna NATUREZA.'); continue; }
      if (subgrupo && !grupo) { problema(`Subgrupo "${subgrupo}" sem grupo.`, 'Preencha a coluna GRUPO.'); continue; }
      if (area && area !== normalizar('SIM') && area !== normalizar('NÃO')) { problema(`PEDE_AREA com "${celula(l.celulas, c.pedeArea)}".`, 'Use SIM ou NÃO, ou deixe vazio.'); continue; }
      let criou = false;
      const kn = normalizar(natureza);
      let n = ha.naturezas.get(kn);
      if (!n) {
        n = { id: null, nome: natureza, pai: null };
        ha.naturezas.set(kn, n);
        plano.naturezas.push([kn, n]);
        novos.push({ chave: kn, descricao: `Natureza ${natureza}` });
        criou = true;
      }
      if (!grupo) { if (!criou) iguais++; continue; }
      const kg = `${kn}>${normalizar(grupo)}`;
      let g = ha.grupos.get(kg);
      if (!g) {
        g = { id: null, nome: grupo, pai: kn };
        ha.grupos.set(kg, g);
        plano.grupos.push([kg, g]);
        novos.push({ chave: kg, descricao: `Grupo ${grupo} (${n.nome})` });
        criou = true;
      }
      if (!subgrupo) { if (!criou) iguais++; continue; }
      const ks = `${kg}>${normalizar(subgrupo)}`;
      const s = ha.subgrupos.get(ks);
      const pede = area === normalizar('SIM');
      if (!s) {
        const novo = { id: null, nome: subgrupo, pai: kg, pedeArea: pede };
        ha.subgrupos.set(ks, novo);
        plano.subgrupos.push([ks, novo]);
        novos.push({ chave: ks, descricao: `${subgrupo} (${n.nome} › ${g.nome})` });
      } else if (area && s.id && s.pedeArea !== pede) {
        plano.areas.push({ id: s.id, pedeArea: pede });
        alterados.push({ chave: ks, descricao: `${s.nome} (${n.nome} › ${g.nome})`, mudancas: [`pede área: ${s.pedeArea ? 'SIM' : 'NÃO'} → ${pede ? 'SIM' : 'NÃO'}`] });
        s.pedeArea = pede;
      } else if (!criou) iguais++;
    }
    for (const m of [ha.naturezas, ha.grupos]) for (const [k, v] of m) if (v.id) plano.ids.set(k, v.id);
    return { previa: { novos, alterados, iguais, problemas, avisos: [] }, plano };
  },

  async aplicar(plano, { tx }) {
    const ids = new Map(plano.ids);
    const um = async (sql: string, p: unknown[]) => (await tx.query<{ id: string }>(sql, p)).rows[0]!.id;
    for (const [k, n] of plano.naturezas) ids.set(k, await um('insert into ocorrencia_natureza (nome, ordem_no_mapa) select $1, coalesce(max(ordem_no_mapa), 0) + 1 from ocorrencia_natureza returning id', [n.nome]));
    for (const [k, g] of plano.grupos) ids.set(k, await um('insert into ocorrencia_grupo (natureza_id, nome) values ($1, $2) returning id', [ids.get(g.pai!), g.nome]));
    for (const [, s] of plano.subgrupos) await tx.query('insert into ocorrencia_subgrupo (grupo_id, nome, pede_area) values ($1, $2, $3)', [ids.get(s.pai!), s.nome, s.pedeArea]);
    for (const a of plano.areas) await tx.query('update ocorrencia_subgrupo set pede_area = $2 where id = $1', [a.id, a.pedeArea]);
    return plano.naturezas.length + plano.grupos.length + plano.subgrupos.length + plano.areas.length;
  },
};

// ---- os municípios ----
const ABA_DOS_MUNICIPIOS = 'MUNICIPIOS';
const DOS_MUNICIPIOS = {
  codigo: { rotulo: 'CODIGO_IBGE', obrigatoria: true, ajuda: 'O código de 7 dígitos do município no IBGE.', texto: true },
  nome: { rotulo: 'MUNICIPIO', obrigatoria: true, ajuda: 'O nome do município.' },
} satisfies Record<string, ColunaModelo>;
type PlanoDosMunicipios = { novos: { codigo: string; nome: string }[]; alterados: { codigo: string; nome: string }[] };

export const importadorDeMunicipios: Importador<PlanoDosMunicipios> = {
  abas: [ABA_DOS_MUNICIPIOS],
  papeis: ['administrador'],
  modelo: { semSandbox: true, abas: [{ nome: ABA_DOS_MUNICIPIOS, colunas: Object.values(DOS_MUNICIPIOS) }] },

  async planejar(abas, { tx }) {
    const aba = abas[ABA_DOS_MUNICIPIOS]!;
    const plano: PlanoDosMunicipios = { novos: [], alterados: [] };
    const novos: ItemPrevia[] = [];
    const alterados: ItemPrevia[] = [];
    const { c, faltam: problemas } = achar(aba, ABA_DOS_MUNICIPIOS, DOS_MUNICIPIOS);
    if (problemas.length) return { previa: { novos, alterados, iguais: 0, problemas, avisos: [] }, plano };
    const ha = new Map((await tx.query<{ codigo_ibge: string; nome: string }>('select codigo_ibge, nome from municipio')).rows.map((m) => [m.codigo_ibge, m.nome]));
    const vistos = new Set<string>();
    let iguais = 0;
    for (const l of aba.linhas) {
      const [codigo, nome] = [celula(l.celulas, c.codigo), celula(l.celulas, c.nome)];
      const problema = (mensagem: string, solucao: string) => problemas.push({ aba: ABA_DOS_MUNICIPIOS, linha: l.linha, mensagem, solucao });
      if (!/^\d{7}$/.test(codigo)) { problema(`Código "${codigo}" de ${nome || 'município'}.`, 'O código do IBGE tem 7 dígitos.'); continue; }
      if (!nome || nome.length > 120) { problema(`Município ${codigo} sem nome (ou grande demais).`, 'Preencha a coluna MUNICIPIO.'); continue; }
      if (vistos.has(codigo)) { problema(`O código ${codigo} aparece mais de uma vez.`, 'Deixe uma linha só por município.'); continue; }
      vistos.add(codigo);
      const atual = ha.get(codigo);
      if (atual === undefined) {
        plano.novos.push({ codigo, nome });
        novos.push({ chave: codigo, descricao: nome });
      } else if (atual !== nome) {
        plano.alterados.push({ codigo, nome });
        alterados.push({ chave: codigo, descricao: nome, mudancas: [`nome: "${atual}" → "${nome}"`] });
      } else iguais++;
    }
    return { previa: { novos, alterados, iguais, problemas, avisos: [] }, plano };
  },

  async aplicar(plano, { tx }) {
    for (const m of plano.novos) await tx.query('insert into municipio (codigo_ibge, nome) values ($1, $2)', [m.codigo, m.nome]);
    for (const m of plano.alterados) await tx.query('update municipio set nome = $2 where codigo_ibge = $1', [m.codigo, m.nome]);
    return plano.novos.length + plano.alterados.length;
  },
};
