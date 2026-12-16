// O relatório da enquete em PDF (6.233, item 213 da validação): para quem acompanha a enquete, as quatro partes do acompanhamento num arquivo para guardar e imprimir: o ranking total, quem não
// votou (com a conta e, no dia do relatório, o afastamento), a votação por unidade e os votos nominais. Sai dos mesmos dados do acompanhamento (`acompanhamento`, apuracao.ts), então o voto que o
// PDF mostra é o que a tela mostra; o que se soma é a antiguidade, os afastados e as categorias sem candidatos. O PDF é desenhado pelo gerador da folha (documentos/folha.ts) e não é guardado em
// `documento_gerado`: não é documento de escala. Parcial com a votação aberta; resultado final depois do encerramento.
import type { ApuracaoDaCategoria, CategoriaDaEnquete, Escolha, Participacao, PessoaDaEnquete, SituacaoDaConta } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { dataDoInstante, geradoEm, linhaDaUnidade, paraArquivo, quemGerou } from '../documentos/comum.ts';
import { desenharFolhas, type BlocoDaFolha, type Documento, type TabelaDaParte } from '../documentos/folha.ts';
import { acompanhamento } from './apuracao.ts';
import { antiguidadeDe, candidatos, categoriasDa, porAntiguidade, type LinhaDaEnquete } from './quem.ts';

type Ranking = ApuracaoDaCategoria['ranking'];
export type RelatorioDaEnquete = {
  titulo: string;
  abreEm: string;
  fechaEm: string;
  /** a votação está aberta (já abriu e ainda não fechou): o relatório é parcial */
  parcial: boolean;
  /** a votação ainda não abriu: não há o que contar */
  naoAbriu: boolean;
  geradoEm: string;
  participacao: Participacao;
  /** `semCandidatos`: ninguém pode ser votado na categoria (a jornada dela não tem militar na unidade) */
  categorias: (CategoriaDaEnquete & { semCandidatos: boolean; ranking: Ranking })[];
  /** quem não votou, por unidade e antiguidade; `afastado`: "afastado (Férias, até 20/03)" para quem está afastado no dia do relatório */
  faltam: { pessoa: PessoaDaEnquete; grupo: string; conta: SituacaoDaConta; afastado: string | null }[];
  /** cada unidade (o grupo do acompanhamento) com "votaram N de M" e o ranking dos votos dados pelos militares dela */
  grupos: { nome: string; votaram: number; total: number; rankings: { categoriaId: string; ranking: Ranking }[] }[];
  /** os votos nominais, um militar por linha, por unidade e antiguidade */
  votos: { votante: PessoaDaEnquete & { grupo: string }; escolhas: Escolha[]; votadoEm: string }[];
};

/** Quem está afastado no dia, com o tipo e o último dia do afastamento: "afastado (Férias, até 20/03)"; de outro ano que o do dia, com o ano: "até 15/01/2028". */
async function afastadosNoDia(c: Consulta, militarIds: string[], dia: string): Promise<Map<string, string>> {
  if (!militarIds.length) return new Map();
  const { rows } = await c.query<{ militar_id: string; tipo: string; ate: string; ano: string }>(
    `select a.militar_id, t.nome as tipo, to_char(a.fim, 'DD/MM') as ate, to_char(a.fim, 'YYYY') as ano
       from afastamento a join tipo_afastamento t on t.id = a.tipo_afastamento_id
      where a.militar_id = any($1::uuid[]) and a.inicio <= $2::date and a.fim >= $2::date`,
    [militarIds, dia],
  );
  return new Map(rows.map((x) => [x.militar_id, `afastado (${x.tipo}, até ${x.ano === dia.slice(0, 4) ? x.ate : `${x.ate}/${x.ano}`})`]));
}

/** Os dados do relatório, a partir do acompanhamento da enquete (`hoje`: o dia de Recife; `agora`: o relógio). */
export async function relatorioDaEnquete(c: Consulta, enquete: LinhaDaEnquete, usuarioId: string, hoje: string, agora: Date): Promise<RelatorioDaEnquete> {
  const ac = await acompanhamento(c, enquete, usuarioId, hoje);
  const categorias = await categoriasDa(c, enquete.id);
  const semCandidatos = new Map<string, boolean>();
  for (const k of categorias) semCandidatos.set(k.id, (await candidatos(c, enquete, k, hoje)).length === 0);
  const ordem = porAntiguidade(await antiguidadeDe(c, [...ac.faltam.map((f) => f.id), ...ac.votos.map((v) => v.votante.id)]));
  const lugarDoGrupo = new Map(ac.grupos.map((g, i) => [g.nome, i]));
  const doGrupo = (nome: string) => lugarDoGrupo.get(nome) ?? ac.grupos.length;
  const afastados = await afastadosNoDia(c, ac.faltam.map((f) => f.id), hoje);
  const porNome = (a: PessoaDaEnquete, b: PessoaDaEnquete) => a.nomeGuerra.localeCompare(b.nomeGuerra, 'pt') || a.lotacao.localeCompare(b.lotacao, 'pt');

  const faltam = ac.faltam
    .map(({ grupo, conta, ...pessoa }) => ({ pessoa, grupo, conta, afastado: afastados.get(pessoa.id) ?? null }))
    .sort((a, b) => doGrupo(a.grupo) - doGrupo(b.grupo) || ordem(a.pessoa, b.pessoa));
  const votos = ac.votos
    .map((v) => ({ votante: v.votante, escolhas: v.escolhas, votadoEm: v.votadoEm }))
    .sort((a, b) => doGrupo(a.votante.grupo) - doGrupo(b.votante.grupo) || ordem(a.votante, b.votante));

  /** O ranking de uma categoria com os votos dados (a contagem, e o nome no empate, como no acompanhamento). */
  const rankingDe = (categoriaId: string, dados: { escolhas: Escolha[] }[]): Ranking => {
    const por = new Map<string, { votado: PessoaDaEnquete; votos: number }>();
    for (const d of dados) for (const x of d.escolhas) if (x.categoriaId === categoriaId) por.set(x.votado.id, { votado: x.votado, votos: (por.get(x.votado.id)?.votos ?? 0) + 1 });
    return [...por.values()].sort((a, b) => b.votos - a.votos || porNome(a.votado, b.votado));
  };

  return {
    titulo: enquete.titulo,
    abreEm: enquete.abreEm.toISOString(),
    fechaEm: enquete.fechaEm.toISOString(),
    parcial: enquete.abreEm <= agora && agora < enquete.fechaEm,
    naoAbriu: agora < enquete.abreEm,
    geradoEm: agora.toISOString(),
    participacao: ac.participacao,
    categorias: categorias.map((k) => ({ ...k, semCandidatos: semCandidatos.get(k.id)!, ranking: ac.apuracao.find((a) => a.categoriaId === k.id)?.ranking ?? [] })),
    faltam,
    grupos: ac.grupos.map((g) => {
      const deles = ac.votos.filter((v) => v.votante.grupo === g.nome);
      return { ...g, rankings: categorias.map((k) => ({ categoriaId: k.id, ranking: rankingDe(k.id, deles) })) };
    }),
    votos,
  };
}

const SEM_CANDIDATOS = 'Ninguém para escolher nesta categoria';
const CONTA: Record<SituacaoDaConta, string> = { ativa: 'Conta ativa', 'sem-conta': 'Sem conta', 'nao-ativada': 'Conta não ativada' };
const CURTO = { operacional: 'Operacional', administrativo: 'Administrativo' } as const;
const nome = (p: Pick<PessoaDaEnquete, 'posto' | 'nomeGuerra'>) => `${p.posto} ${p.nomeGuerra}`;
const quantos = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** As quatro partes, no desenho da folha: o ranking total, quem não votou, a votação por unidade e os votos. */
function secoes(r: RelatorioDaEnquete): BlocoDaFolha[] {
  // "ainda" só enquanto a votação não terminou
  const semVoto = r.parcial || r.naoAbriu ? 'Nenhum voto ainda' : 'Nenhum voto';
  // o título curto da coluna ("Operacional") vale quando distingue as categorias; com duas da mesma arte, vale o nome delas
  const artesDistintas = new Set(r.categorias.map((k) => k.arte)).size === r.categorias.length;
  const ranking: BlocoDaFolha = {
    tipo: 'parte',
    titulo: 'Ranking total',
    quantos: `${r.participacao.votaram} de ${r.participacao.total} votaram`,
    tabelas: r.categorias.map((k): TabelaDaParte => ({
      titulo: k.nome,
      colunas: [{ titulo: '#', peso: 0.6, direita: true }, { titulo: 'Militar', peso: 3, negrito: true }, { titulo: 'Lotação', peso: 3 }, { titulo: 'Votos', peso: 1, direita: true }],
      linhas: k.ranking.map((x, i) => [String(i + 1), nome(x.votado), x.votado.lotacao, String(x.votos)]),
      vazio: k.semCandidatos ? SEM_CANDIDATOS : semVoto,
    })),
  };

  const unidades = [...new Set(r.faltam.map((f) => f.grupo))];
  const faltam: BlocoDaFolha = {
    tipo: 'parte',
    titulo: 'Quem não votou',
    quantos: quantos(r.faltam.length, 'militar', 'militares'),
    tabelas: unidades.length
      ? unidades.map((g): TabelaDaParte => {
          const deles = r.faltam.filter((f) => f.grupo === g);
          return {
            titulo: g,
            detalhe: quantos(deles.length, 'não votou', 'não votaram'),
            colunas: [{ titulo: 'Militar', peso: 3, negrito: true }, { titulo: 'Lotação', peso: 3 }, { titulo: 'Conta', peso: 2 }, { titulo: 'Afastamento', peso: 3 }],
            linhas: deles.map((f) => [nome(f.pessoa), f.pessoa.lotacao, CONTA[f.conta], f.afastado ?? '']),
          };
        })
      : [{ colunas: [], linhas: [], vazio: 'Todos os militares já votaram.' }],
  };

  const porUnidade: BlocoDaFolha = {
    tipo: 'parte',
    titulo: 'Votação por unidade',
    quantos: quantos(r.grupos.length, 'unidade', 'unidades'),
    tabelas: r.grupos.map((g): TabelaDaParte => {
      const linhas = Math.max(1, ...g.rankings.map((x) => x.ranking.length));
      return {
        titulo: g.nome,
        detalhe: `votaram ${g.votaram} de ${g.total}`,
        colunas: [{ titulo: '#', peso: 0.5, direita: true }, ...r.categorias.flatMap((k) => [{ titulo: k.nome, peso: 4, negrito: true }, { titulo: 'Votos', peso: 1, direita: true }])],
        linhas: Array.from({ length: linhas }, (_, i) => [
          String(i + 1),
          ...r.categorias.flatMap((k) => {
            const lista = g.rankings.find((x) => x.categoriaId === k.id)!.ranking;
            if (!lista.length) return i === 0 ? [k.semCandidatos ? SEM_CANDIDATOS : 'Nenhum voto', ''] : ['', ''];
            const x = lista[i];
            return x ? [nome(x.votado), String(x.votos)] : ['', ''];
          }),
        ]),
      };
    }),
  };

  const grupos = [...new Set(r.votos.map((v) => v.votante.grupo))];
  const votos: BlocoDaFolha = {
    tipo: 'parte',
    titulo: 'Relatório de votos',
    quantos: `${quantos(r.votos.length, 'militar', 'militares')}, por unidade e antiguidade`,
    tabelas: grupos.length
      ? grupos.map((g): TabelaDaParte => {
          const deles = r.votos.filter((v) => v.votante.grupo === g);
          return {
            titulo: g,
            detalhe: quantos(deles.length, 'voto', 'votos'),
            colunas: [{ titulo: 'Militar', peso: 3, negrito: true }, ...r.categorias.map((k) => ({ titulo: artesDistintas ? CURTO[k.arte] : k.nome, peso: 3 })), { titulo: 'Quando', peso: 2.4 }],
            linhas: deles.map((v) => [
              nome(v.votante),
              ...r.categorias.map((k) => {
                const p = v.escolhas.find((x) => x.categoriaId === k.id)?.votado;
                return p ? `${nome(p)} (${p.lotacao})` : k.semCandidatos ? '—' : 'sem voto';
              }),
              geradoEm(new Date(v.votadoEm)),
            ]),
          };
        })
      : [{ colunas: [], linhas: [], vazio: semVoto }],
  };
  return [ranking, faltam, porUnidade, votos];
}

/** O documento que o gerador da folha desenha: cabeçalho da unidade, a marca de parcial ou de final com a data e a hora, e as quatro partes. */
export function documentoDoRelatorio(r: RelatorioDaEnquete, o: { linhaDaUnidade: string; por: string }): Documento {
  const quando = geradoEm(new Date(r.geradoEm));
  const fecha = geradoEm(new Date(r.fechaEm));
  return {
    cabecalho: { linhaDaUnidade: o.linhaDaUnidade, estado: { previa: false, rotulo: r.naoAbriu ? 'Votação não aberta' : r.parcial ? 'Relatório parcial' : 'Resultado final', em: quando } },
    titulo: `Relatório · ${r.titulo}`,
    subtitulo: `Votação de ${dataDoInstante(r.abreEm)} a ${dataDoInstante(r.fechaEm)} · ${r.participacao.votaram} de ${r.participacao.total} votaram`,
    blocos: [
      r.naoAbriu
        ? { tipo: 'nota', titulo: 'A votação ainda não abriu.', texto: `Ela abre em ${geradoEm(new Date(r.abreEm))}. Por enquanto não há votos para contar.`, tom: 'pendencia' }
        : r.parcial
          ? { tipo: 'nota', titulo: 'Relatório parcial: a votação ainda está aberta.', texto: `Números de ${quando}. Eles mudam até o encerramento, em ${fecha}.`, tom: 'pendencia' }
          : { tipo: 'nota', titulo: 'Resultado final', texto: `A votação terminou em ${fecha}.`, tom: 'neutro' },
      ...secoes(r),
    ],
    assinatura: null,
    rodape: { geradoEm: quando, por: o.por },
  };
}

/** O PDF do relatório e o nome do arquivo ("relatorio-destaques-do-2o-gb-2027-03-12.pdf"). */
export async function pdfDoRelatorio(c: Consulta, enquete: LinhaDaEnquete, usuarioId: string, hoje: string, agora: Date): Promise<{ pdf: Uint8Array; nome: string }> {
  const r = await relatorioDaEnquete(c, enquete, usuarioId, hoje, agora);
  const pdf = await desenharFolhas(documentoDoRelatorio(r, { linhaDaUnidade: (await linhaDaUnidade(c, enquete.unidadeId)).linha, por: await quemGerou(c, usuarioId) }));
  return { pdf, nome: `relatorio-${paraArquivo(enquete.titulo)}-${hoje}.pdf` };
}
