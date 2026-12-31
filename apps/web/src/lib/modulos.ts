import type { LinkProps } from '@tanstack/react-router';
import type { CartaContada, IdDoModuloComSituacao } from 'contratos';
import {
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  Layers,
  Clock,
  Cake,
  ClipboardCheck,
  Contact,
  Eye,
  FileText,
  Flame,
  FlaskConical,
  Gauge,
  Grid3x3,
  GraduationCap,
  History,
  LayoutGrid,
  ListTree,
  Map as MapIcon,
  MapPinned,
  MessageSquareText,
  Medal,
  Network,
  PieChart,
  Search,
  Settings,
  Shield,
  Siren,
  Sun,
  Table2,
  Truck,
  UserCheck,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { ehAdministrador, ehGestorNaUnidade, ehGestorOuAdministrador, ehMilitarComum, temAssunto, temNivelNaUnidade, type Eu, type EuDaApi } from '@/api/eu';
import { mesPorExtenso } from '@/lib/saudacao';

/** O nome do mês de um 'aaaa-mm' ('2026-12' -> 'dezembro'). */
const nomeDoMes = (mes: string) => mesPorExtenso(new Date(`${mes}-15T12:00:00Z`));

export type Item = { nome: string; icone: LucideIcon; para?: LinkProps['to']; /** O item só aparece para quem passa neste teste (sem ele, todos veem). `hoje`: o que o menu sabe do dia da pessoa (6.117). */ ve?: (eu: Eu | EuDaApi, hoje?: { registra: boolean }) => boolean; /** Só o endereço exato deixa o item destacado (e não os de baixo dele, que são itens à parte). */ exato?: boolean };
export type IdModulo = 'laboratorio' | 'instrucoes' | 'escalas' | 'peculio' | 'visualizacao' | 'meu-voluntariado' | 'minha-ficha' | 'configuracoes' | 'estrutura' | 'ocorrencias';

/**
 * Um módulo do sistema: o atalho da tela inicial e o trilho de dentro dele. `itens` são os blocos do trilho (vazio = sem trilho) e `pe` os itens
 * de baixo (configurações, ajuda). `rota` null = ainda não existe (o atalho não é link, e a situação diz quando chega).
 */
export interface Modulo {
  id: IdModulo;
  nome: string;
  /** O nome do módulo na primeira linha do menu (9.3), quando é mais curto que o do bloco da tela inicial ("Ver Escalas" para "Visualização de escalas"). Sem ele, vale o `nome`. */
  nomeNoMenu?: string;
  /** A linha de situação do atalho (6.42), montada só com o que a tela já sabe: a unidade de trabalho e o dia de hoje. Sem consulta nova. */
  situacao(eu: Eu, agora: Date): string;
  rota: LinkProps['to'] | null;
  /** Para onde o atalho leva esta pessoa, quando não é a `rota` de todos (o Pecúlio leva quem não tem nível de acesso direto à Consulta). */
  rotaDe?(eu: Eu | EuDaApi): LinkProps['to'];
  icone: LucideIcon;
  ve(eu: Eu | EuDaApi): boolean;
  /** A carta do módulo leva a marca "Sua função" na tela inicial (6.102.1), para quem passa neste teste. */
  daFuncao?(eu: Eu | EuDaApi): boolean;
  itens: Item[][];
  pe?: Item[];
}

/** O nome do módulo na primeira linha do menu (9.3): o `nomeNoMenu`, ou o nome que o módulo já tem. */
export const nomeDoModuloNoMenu = (m: Modulo): string => m.nomeNoMenu ?? m.nome;

const temPapel = (eu: Eu | EuDaApi) => !ehMilitarComum(eu);
/** A pessoa está numa unidade só de consulta (só o `Eu` das telas sabe disso). */
const soConsulta = (eu: Eu | EuDaApi) => 'soConsulta' in eu && eu.soConsulta;
/** Os itens do trilho que não existem numa unidade só de consulta: tudo o que altera ou cadastra. */
const foraDaConsulta = (eu: Eu | EuDaApi) => !soConsulta(eu);
/** As telas de escala que abrem numa unidade só de consulta (a Confecção só lê nelas); o primeiro trecho do endereço de cada uma. */
export const TELAS_DE_LEITURA = new Set(['grade', 'escala-do-mes', 'efetivo-por-dia', 'efetivo-do-dia', 'painel-do-mes', 'voluntariado', 'cotas']);

const MODULOS_SEM_SITUACAO: Modulo[] = [
  {
    id: 'escalas',
    nome: 'Confecção de escalas',
    nomeNoMenu: 'Confecção de Escalas',
    // a unidade não entra na frase: já está no Topo, e o artigo erraria o gênero ("da 2º GB")
    situacao: (eu, agora) => `Escalas de ${mesPorExtenso(agora)}${eu.soConsulta ? ', só para ver' : ''}`,
    // a Confecção abre no Efetivo do dia (6.232, item 212 da validação): a Grade geral carrega o mês inteiro de todos os militares, e só abre quando a pessoa a escolhe (o menu e os links diretos continuam levando a ela)
    rota: '/efetivo-por-dia',
    icone: LayoutGrid,
    // gerir as escalas da unidade é da linha (o nível de acesso); o assunto Escalas (o efetivo do alcance) entra na 6.95. Quem não tem nível de acesso mas vê a escala em montagem de alguma unidade (as camadas de visão) também a abre, só para consulta
    ve: (eu) => temPapel(eu) || eu.unidadesSoConsulta.length > 0,
    daFuncao: () => true,
    itens: [
      [
        { nome: 'Efetivo do dia', icone: Sun, para: '/efetivo-por-dia' },
        { nome: 'Grade geral', icone: LayoutGrid, para: '/grade' },
        { nome: 'Escala do mês', icone: ListTree, para: '/escala-do-mes' },
        { nome: 'Escala dos oficiais', icone: Medal, para: '/oficiais', ve: (eu) => 'unidade' in eu && ehGestorNaUnidade(eu) && foraDaConsulta(eu) },
      ],
      [
        { nome: 'Painel do mês', icone: ChartColumn, para: '/painel-do-mes' },
        { nome: 'Voluntariado', icone: CalendarCheck, para: '/voluntariado' },
        { nome: 'Cotas', icone: PieChart, para: '/cotas' },
      ],
      [
        { nome: 'Militares', icone: Users, para: '/militares', ve: foraDaConsulta },
        { nome: 'Turnos', icone: Clock, para: '/servicos', ve: foraDaConsulta },
        { nome: 'Modelos de guarnição', icone: Shield, para: '/guarnicoes', ve: foraDaConsulta },
        { nome: 'Escalas', icone: FileText, para: '/escalas', ve: foraDaConsulta },
        { nome: 'Feriados', icone: CalendarDays, para: '/feriados', ve: foraDaConsulta },
      ],
    ],
    pe: [
      { nome: 'Configurações da escala', icone: Settings, para: '/configuracoes-da-escala' },
    ],
  },
  // um só Pecúlio (6.113): quem cuida do assunto Pecúlio entra pelo da unidade, com "Sua função"; os outros, direto no Pecúlio Geral (a pesquisa de todos os militares), e só ele no trilho
  {
    id: 'peculio',
    nome: 'Pecúlio Digital',
    nomeNoMenu: 'Pecúlio',
    situacao: () => 'Contatos e dados dos militares',
    rota: '/peculio',
    rotaDe: (eu) => (temAssunto(eu, 'peculio') ? '/peculio' : '/peculio/pesquisar'),
    icone: Contact,
    ve: () => true,
    daFuncao: (eu) => temAssunto(eu, 'peculio'),
    itens: [[
      { nome: 'Pecúlio da unidade', icone: Contact, para: '/peculio', ve: (eu) => temAssunto(eu, 'peculio'), exato: true },
      { nome: 'Pecúlio Geral', icone: Search, para: '/peculio/pesquisar' },
      { nome: 'Aniversários', icone: Cake, para: '/peculio/aniversarios', ve: (eu) => temAssunto(eu, 'peculio') },
      { nome: 'Atualizações pedidas', icone: ClipboardCheck, para: '/peculio/atualizacoes', ve: (eu) => temAssunto(eu, 'peculio') },
    ]],
  },
  // a árvore de unidades (entrega 6.26): quem tem nível de acesso a vê; só quem tem poder sobre ela a edita (cada unidade diz o que a pessoa pode fazer)
  { id: 'estrutura', nome: 'Árvore hierárquica', situacao: () => 'Do CBMPE até a sua seção', rota: '/estrutura', icone: Network, ve: temPapel, daFuncao: () => true, itens: [] },
  // a Visualização é de todos (a fase 7): o militar vê o que é dele e as escalas abertas à corporação, sem entrar no módulo de escalas
  {
    id: 'visualizacao',
    nome: 'Visualização de escalas',
    nomeNoMenu: 'Ver Escalas',
    situacao: () => 'Sua escala e as da corporação',
    rota: '/minha-escala',
    // a conta sem militar (o administrador de instalação) não tem escala própria: abre nas escalas da corporação
    rotaDe: (eu) => (eu.militar ? '/minha-escala' : '/escalas-da-corporacao'),
    icone: Eye,
    ve: () => true,
    itens: [[
      { nome: 'Minha escala', icone: CalendarDays, para: '/minha-escala', ve: (eu) => Boolean(eu.militar) },
      { nome: 'Escalas', icone: Layers, para: '/escalas-da-corporacao' },
      // a foto do dia (6.158): todas as escalas da unidade num dia de serviço, só para ver
      { nome: 'Efetivo do dia', icone: Users, para: '/efetivo-da-corporacao' },
    ]],
  },
  // o Meu voluntariado é carta própria de todo militar (6.113): o lembrete de quem não marcou o mês seguinte (6.186.1), ou o que fazer
  {
    id: 'meu-voluntariado',
    nome: 'Meu voluntariado',
    nomeNoMenu: 'Voluntariado',
    situacao: (eu) => (eu.lembreteVoluntariado ? `Você ainda não marcou nada para ${nomeDoMes(eu.lembreteVoluntariado)}` : 'Marque os dias em que pode trabalhar'),
    rota: '/meu-voluntariado',
    icone: CalendarCheck,
    ve: (eu) => Boolean(eu.militar),
    itens: [],
  },
  // as Instruções (6.88), com a situação do módulo (6.244), para quem é militar ou tem a competência Instrução. "Esta semana" é de todos; o cronograma é da gestão da unidade (a linha) e o painel e o registro, de quem cuida do assunto Instrução
  {
    id: 'instrucoes',
    nome: 'Instruções',
    situacao: () => 'O que estudar e quem leu',
    rota: '/instrucoes',
    icone: GraduationCap,
    ve: (eu) => Boolean(eu.militar) || temAssunto(eu, 'instrucao'),
    itens: [[
      { nome: 'Esta semana', icone: GraduationCap, para: '/instrucoes', exato: true },
      // de quem cuida do assunto e de quem está de serviço hoje na unidade da lotação (o adjunto ou quem o substitui, 6.117)
      { nome: 'Registrar a instrução de hoje', icone: CalendarCheck, para: '/instrucoes/registrar', ve: (eu, hoje) => temAssunto(eu, 'instrucao') || !!hoje?.registra },
      // o gestor cadastra o cronograma; o auxiliar administrativo (qualquer nível na unidade) e a SICT abrem só o quadro "Fotos guardadas" (6.270)
      { nome: 'Cronograma', icone: CalendarDays, para: '/instrucoes/cronograma', ve: (eu) => 'unidade' in eu && foraDaConsulta(eu) && (temNivelNaUnidade(eu) || temAssunto(eu, 'instrucao', eu.unidade.id)) },
      { nome: 'Painel', icone: PieChart, para: '/instrucoes/painel', ve: (eu) => temAssunto(eu, 'instrucao') },
      // o acervo único das Instruções (6.245.1): as pastas, os materiais e os baralhos do quiz; todo militar vê (o que cada um alcança, a API diz); é o único "Acervo" do módulo
      { nome: 'Acervo', icone: Layers, para: '/instrucoes/acervo' },
    ],
    // o quiz da instrução (6.118) é do módulo das Instruções (6.244.3): o militar entra na sala e quem pode conduzir abre a dela; os endereços /quiz continuam os mesmos
    [
      { nome: 'Salas', icone: Gauge, para: '/quiz', exato: true },
      { nome: 'Deficiências', icone: PieChart, para: '/quiz/deficiencias' },
    ]],
  },
  // o registro de ocorrências (6.210): o serviço é de quem despacha, da guarnição empenhada e de quem tem nível (a API diz o que cada um vê; a tela não sabe quem está de serviço, por isso a carta é de todo militar)
  {
    id: 'ocorrencias',
    nome: 'Ocorrências',
    situacao: () => 'O serviço e as guarnições',
    rota: '/ocorrencias',
    icone: Siren,
    ve: (eu) => Boolean(eu.militar) || temPapel(eu),
    itens: [
      [
        { nome: 'Ocorrências', icone: Siren, para: '/ocorrencias', exato: true },
        { nome: 'Guarnições do dia', icone: Truck, para: '/ocorrencias/guarnicoes' },
        { nome: 'Mapa', icone: MapIcon, para: '/ocorrencias/mapa' },
      ],
      // os números (6.210.4): a Tabela e o Histórico são a mesma tela, o Espelho do Mapa e o relatório de Incêndios florestais saem das finalizadas
      [
        { nome: 'Tabela', icone: Table2, para: '/ocorrencias/tabela' },
        { nome: 'Histórico', icone: History, para: '/ocorrencias/historico' },
        { nome: 'Espelho do Mapa', icone: Grid3x3, para: '/ocorrencias/espelho' },
        { nome: 'Incêndios florestais', icone: Flame, para: '/ocorrencias/incendios-florestais' },
      ],
      // as listas, só para quem mantém; as telas vêm com os cadastros (6.210.1): o `as` sai quando as rotas existirem
      [
        { nome: 'Quem despacha', icone: UserCheck, para: '/ocorrencias/quem-despacha', ve: (eu) => ehGestorOuAdministrador(eu) || temAssunto(eu, 'ocorrencias') },
        { nome: 'Classificação', icone: ListTree, para: '/ocorrencias/classificacao', ve: (eu) => ehAdministrador(eu) },
        { nome: 'Motivos de finalização', icone: ClipboardCheck, para: '/ocorrencias/motivos', ve: (eu) => ehAdministrador(eu) },
        { nome: 'Área de atendimento', icone: MapPinned, para: '/ocorrencias/area-de-atendimento', ve: (eu) => ehGestorOuAdministrador(eu) || temAssunto(eu, 'ocorrencias') },
      ],
    ],
  },
  { id: 'minha-ficha', nome: 'Minha ficha', situacao: () => 'Seus dados e o seu telefone', rota: '/minha-ficha', icone: UserRound, ve: () => true, itens: [] },
  // o painel das configurações gerais (entrega 6.26): todos abrem, e cada seção só aparece para quem a vê; as configurações da escala ficam no módulo de escalas
  { id: 'configuracoes', nome: 'Configurações', situacao: () => 'Suas preferências', rota: '/configuracoes', icone: Settings, ve: () => true, itens: [] },
];

/**
 * A situação do módulo (6.244): publicado, todos veem; em desenvolvimento, só quem foi liberado (o administrador, todos). Sem a lista `modulos` (resposta antiga) vale publicado. No Laboratório o `eu` é o do
 * perfil de teste, que nunca traz módulo em desenvolvimento: lá tudo é visível.
 */
export function vePelaSituacao(eu: Eu | EuDaApi, id: IdDoModuloComSituacao): boolean {
  const m = eu.modulos;
  if (!m || !m.emDesenvolvimento.includes(id)) return true;
  return m.liberado.includes(id);
}

/**
 * Os ids do site e os da lista de situações (contratos) andam juntos: o Quiz é do módulo das Instruções e segue a situação delas (6.244.3), o Laboratório não é uma carta de `MODULOS` e as
 * Configurações são sempre publicadas. Um id novo num lado sem o outro faz esta linha deixar de compilar (o tipo vira `never`).
 */
type Igual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
export const IDS_DOS_MODULOS_CONFEREM: Igual<Exclude<IdModulo, 'laboratorio' | 'configuracoes'>, Exclude<IdDoModuloComSituacao, 'laboratorio'>> = true;

/** O id da situação que vale para o módulo do site; `null`: sem situação (sempre publicado). */
const idDaSituacao = (id: IdModulo): IdDoModuloComSituacao | null => (id === 'configuracoes' ? null : id);

/** Os módulos, cada um com o `ve` passando antes pela situação dele. */
export const MODULOS: Modulo[] = MODULOS_SEM_SITUACAO.map((m) => {
  const situacao = idDaSituacao(m.id);
  return situacao ? { ...m, ve: (eu) => vePelaSituacao(eu, situacao) && m.ve(eu) } : m;
});

/**
 * O Laboratório como módulo do trilho (6.244.3): o endereço `/laboratorio/…` é dele, com um item só, os Retornos, que são do administrador. Não é uma carta (a do Laboratório abre a escolha do perfil
 * de teste, e os acessos dela não se contam), por isso não está em `MODULOS`.
 */
export const MODULO_DO_LABORATORIO: Modulo = {
  id: 'laboratorio',
  nome: 'Laboratório',
  situacao: () => 'O que acharam das ferramentas em teste.',
  rota: null,
  icone: FlaskConical,
  ve: (eu) => vePelaSituacao(eu, 'laboratorio') && ehAdministrador(eu),
  itens: [[{ nome: 'Retornos', icone: MessageSquareText, para: '/laboratorio/retornos', exato: true }]],
};

/** A linha da carta de um módulo em desenvolvimento para quem foi liberado (6.244.2): a carta não consulta o módulo no real. */
export const SITUACAO_EM_DESENVOLVIMENTO = 'Em desenvolvimento: abre com dados de teste.';

/** O módulo em desenvolvimento a que a rota pertence (`/instrucoes*` e `/quiz*`: Instruções; `/ocorrencias*`: Ocorrências); o resto, `null`. */
export function moduloDaRota(pathname: string): IdDoModuloComSituacao | null {
  const primeiro = (pathname.split('/')[1] ?? '').toLowerCase();
  if (primeiro === 'instrucoes' || primeiro === 'quiz') return 'instrucoes';
  return primeiro === 'ocorrencias' ? 'ocorrencias' : null;
}

const porId = (id: IdModulo) => MODULOS.find((m) => m.id === id)!;
/** O primeiro trecho do endereço de cada tela e o módulo dela (as fichas em /militares dependem da origem). */
const DO_PECULIO = new Set(['peculio']);
const DA_CONFECCAO = new Set(['grade', 'escala-do-mes', 'efetivo-por-dia', 'efetivo-do-dia', 'painel-do-mes', 'oficiais', 'voluntariado', 'cotas', 'servicos', 'escalas', 'guarnicoes', 'feriados', 'configuracoes-da-escala', 'militares']);

/**
 * O módulo a que o endereço pertence; null na tela inicial e em endereços que não existem. A ficha aberta pelo Pecúlio (`?de=peculio`) é do
 * Pecúlio; aberta por qualquer outro caminho, da Confecção.
 */
export function moduloDoEndereco(caminho: string, busca: Record<string, unknown>): Modulo | null {
  // o roteador casa os endereços sem diferenciar maiúsculas: /Militares abre a mesma tela, e a barreira tem de pegar também
  const primeiro = (caminho.split('/')[1] ?? '').toLowerCase();
  if (primeiro === 'minha-ficha') return porId('minha-ficha');
  // a Consulta de militares (e a ficha de consulta) é uma tela do Pecúlio; o endereço antigo continua valendo
  if (primeiro === 'consulta') return porId('peculio');
  // o cadastro das enquetes (6.122) é uma seção das configurações; a votação e o acompanhamento não são de módulo nenhum
  if (primeiro === 'destaques') return (caminho.split('/')[2] ?? '').toLowerCase() === 'enquetes' ? porId('configuracoes') : null;
  if (primeiro === 'estrutura') return porId('estrutura');
  if (primeiro === 'instrucoes') return porId('instrucoes');
  // o quiz da instrução é do módulo das Instruções (6.244.3); os acessos a ele contam para a carta delas
  if (primeiro === 'quiz') return porId('instrucoes');
  if (primeiro === 'laboratorio') return MODULO_DO_LABORATORIO;
  if (primeiro === 'ocorrencias') return porId('ocorrencias');
  if (primeiro === 'meu-voluntariado') return porId('meu-voluntariado');
  if (primeiro === 'minha-escala' || primeiro === 'escalas-da-corporacao' || primeiro === 'efetivo-da-corporacao') return porId('visualizacao');
  // o modelo de guarnição voltou ao menu da Confecção (6.291, /guarnicoes); o endereço de antes, /configuracoes/modelos-de-guarnicao/:id, só redireciona (e segue na Confecção enquanto redireciona)
  if (primeiro === 'configuracoes') return (caminho.split('/')[2] ?? '').toLowerCase() === 'modelos-de-guarnicao' ? porId('escalas') : porId('configuracoes');
  if (primeiro === 'militares' && busca.de === 'peculio') return porId('peculio');
  if (DO_PECULIO.has(primeiro)) return porId('peculio');
  if (DA_CONFECCAO.has(primeiro)) return porId('escalas');
  return null;
}

/** A carta da tela inicial a que o endereço pertence, para contar os acessos (6.102.2): a do módulo do endereço; null na tela inicial e no que não tem carta. */
export function cartaDoEndereco(caminho: string, busca: Record<string, unknown>): CartaContada | null {
  const id = moduloDoEndereco(caminho, busca)?.id;
  // as Ocorrências e o Laboratório não estão entre as cartas contadas (o banco só aceita as de `CARTAS_CONTADAS`): não contam
  return id && id !== 'laboratorio' && id !== 'ocorrencias' ? id : null;
}
