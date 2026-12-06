import type { LinkProps } from '@tanstack/react-router';
import type { CartaContada } from 'contratos';
import {
  CalendarCheck,
  CalendarDays,
  Layers,
  Clock,
  Cake,
  Contact,
  Eye,
  FileText,
  Gauge,
  GraduationCap,
  LayoutGrid,
  ListTree,
  Medal,
  Network,
  PieChart,
  Search,
  Settings,
  Sun,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { ehGestorNaUnidade, ehMilitarComum, temAssunto, type Eu, type EuDaApi } from '@/api/eu';
import { emLaboratorio } from '@/laboratorio/modo';
import { mesPorExtenso } from '@/lib/saudacao';

/** O nome do mês de um 'aaaa-mm' ('2026-12' -> 'dezembro'). */
const nomeDoMes = (mes: string) => mesPorExtenso(new Date(`${mes}-15T12:00:00Z`));

export type Item = { nome: string; icone: LucideIcon; para?: LinkProps['to']; /** O item só aparece para quem passa neste teste (sem ele, todos veem). */ ve?: (eu: Eu | EuDaApi) => boolean; /** Só o endereço exato deixa o item destacado (e não os de baixo dele, que são itens à parte). */ exato?: boolean };
export type IdModulo = 'quiz' | 'instrucoes' | 'escalas' | 'peculio' | 'peculio-digital' | 'visualizacao' | 'minha-ficha' | 'configuracoes' | 'estrutura';

/**
 * Um módulo do sistema: o atalho da tela inicial e o trilho de dentro dele. `itens` são os blocos do trilho (vazio = sem trilho) e `pe` os itens
 * de baixo (configurações, ajuda). `rota` null = ainda não existe (o atalho não é link, e a situação diz quando chega).
 */
export interface Modulo {
  id: IdModulo;
  nome: string;
  /** A linha de situação do atalho (6.42), montada só com o que a tela já sabe: a unidade de trabalho e o dia de hoje. Sem consulta nova. */
  situacao(eu: Eu, agora: Date): string;
  rota: LinkProps['to'] | null;
  /** Para onde o atalho leva esta pessoa, quando não é a `rota` de todos (o Pecúlio leva quem não tem nível de acesso direto à Consulta). */
  rotaDe?(eu: Eu | EuDaApi): LinkProps['to'];
  icone: LucideIcon;
  ve(eu: Eu | EuDaApi): boolean;
  /** A carta do módulo leva a marca "Sua função" na tela inicial (6.102.1). */
  daFuncao?: true;
  /** A carta aparece na tela inicial, quando não é para todos os que veem o módulo (6.102.1); sem isto, vale `ve`. */
  naInicial?(eu: Eu): boolean;
  itens: Item[][];
  pe?: Item[];
}

const temPapel = (eu: Eu | EuDaApi) => !ehMilitarComum(eu);
/** A pessoa está numa unidade só de consulta (só o `Eu` das telas sabe disso). */
const soConsulta = (eu: Eu | EuDaApi) => 'soConsulta' in eu && eu.soConsulta;
/** Os itens do trilho que não existem numa unidade só de consulta: tudo o que altera ou cadastra. */
const foraDaConsulta = (eu: Eu | EuDaApi) => !soConsulta(eu);
/** As telas de escala que abrem numa unidade só de consulta (a Confecção só lê nelas); o primeiro trecho do endereço de cada uma. */
export const TELAS_DE_LEITURA = new Set(['grade', 'escala-do-mes', 'efetivo-por-dia', 'efetivo-do-dia', 'voluntariado', 'cotas']);

export const MODULOS: Modulo[] = [
  {
    id: 'escalas',
    nome: 'Confecção de escalas',
    // a unidade não entra na frase: já está no Topo, e o artigo erraria o gênero ("da 2º GB")
    situacao: (eu, agora) => `Escalas de ${mesPorExtenso(agora)}${eu.soConsulta ? ', só para ver' : ''}`,
    rota: '/grade',
    icone: LayoutGrid,
    // gerir as escalas da unidade é da linha (o nível de acesso); o assunto Escalas (o efetivo do alcance) entra na 6.95. Quem não tem nível de acesso mas vê a escala em montagem de alguma unidade (as camadas de visão) também a abre, só para consulta
    ve: (eu) => temPapel(eu) || eu.unidadesSoConsulta.length > 0,
    daFuncao: true,
    itens: [
      [
        { nome: 'Grade geral', icone: LayoutGrid, para: '/grade' },
        { nome: 'Escala do mês', icone: ListTree, para: '/escala-do-mes' },
        { nome: 'Efetivo por dia', icone: Sun, para: '/efetivo-por-dia' },
        { nome: 'Escala dos oficiais', icone: Medal, para: '/oficiais', ve: (eu) => 'unidade' in eu && ehGestorNaUnidade(eu) && foraDaConsulta(eu) },
      ],
      [
        { nome: 'Voluntariado', icone: CalendarCheck, para: '/voluntariado' },
        { nome: 'Cotas', icone: PieChart, para: '/cotas' },
      ],
      [
        { nome: 'Militares', icone: Users, para: '/militares', ve: foraDaConsulta },
        { nome: 'Turnos', icone: Clock, para: '/servicos', ve: foraDaConsulta },
        { nome: 'Escalas', icone: FileText, para: '/escalas', ve: foraDaConsulta },
        { nome: 'Feriados', icone: CalendarDays, para: '/feriados', ve: foraDaConsulta },
      ],
    ],
    pe: [
      { nome: 'Configurações da escala', icone: Settings, para: '/configuracoes-da-escala' },
    ],
  },
  // o Pecúlio é do militar com conta, e a Consulta de militares é uma tela dele (entrega 6.26): quem não cuida do assunto Pecúlio entra direto na Consulta e vê só ela
  // no trilho; quem cuida vê a lista do Pecúlio e a Consulta
  {
    id: 'peculio',
    nome: 'Pecúlio Geral',
    situacao: () => 'Contatos e cadastros',
    rota: '/peculio',
    rotaDe: (eu) => (temAssunto(eu, 'peculio') ? '/peculio' : '/peculio/pesquisar'),
    icone: Contact,
    ve: () => true,
    // na tela inicial a carta do Pecúlio Geral é de quem cuida do assunto; os outros entram pelo Pecúlio Digital
    naInicial: (eu) => temAssunto(eu, 'peculio'),
    daFuncao: true,
    itens: [[
      { nome: 'Pecúlio da unidade', icone: Contact, para: '/peculio', ve: (eu) => temAssunto(eu, 'peculio'), exato: true },
      { nome: 'Pecúlio Digital', icone: Search, para: '/peculio/pesquisar' },
      { nome: 'Aniversários', icone: Cake, para: '/peculio/aniversarios', ve: (eu) => temAssunto(eu, 'peculio') },
    ]],
  },
  // a pesquisa de militares como carta própria da tela inicial (6.102.1). O endereço /peculio/pesquisar continua do módulo `peculio` (`moduloDoEndereco` nunca devolve este): a barreira e o trilho não mudam
  { id: 'peculio-digital', nome: 'Pecúlio Digital', situacao: () => 'Contatos e dados dos militares', rota: '/peculio/pesquisar', icone: Search, ve: () => true, itens: [] },
  // a árvore de unidades (entrega 6.26): quem tem nível de acesso a vê; só quem tem poder sobre ela a edita (cada unidade diz o que a pessoa pode fazer)
  { id: 'estrutura', nome: 'Árvore hierárquica', situacao: () => 'Do CBMPE até a sua seção', rota: '/estrutura', icone: Network, ve: temPapel, daFuncao: true, itens: [] },
  // a Visualização é de todos (a fase 7): o militar vê o que é dele e as escalas abertas à corporação, sem entrar no módulo de escalas
  {
    id: 'visualizacao',
    nome: 'Visualização de escalas',
    situacao: (eu) => {
      const aberta = eu.coletasAbertas?.[0];
      return aberta ? `O voluntariado de ${nomeDoMes(aberta)} está aberto` : 'Sua escala e o seu voluntariado';
    },
    rota: '/minha-escala',
    // a conta sem militar (o administrador de instalação) não tem escala própria: abre nas escalas da corporação
    rotaDe: (eu) => (eu.militar ? '/minha-escala' : '/escalas-da-corporacao'),
    icone: Eye,
    ve: () => true,
    itens: [[
      { nome: 'Minha escala', icone: CalendarDays, para: '/minha-escala', ve: (eu) => Boolean(eu.militar) },
      { nome: 'Meu voluntariado', icone: CalendarCheck, para: '/meu-voluntariado', ve: (eu) => Boolean(eu.militar) },
      { nome: 'Escalas', icone: Layers, para: '/escalas-da-corporacao' },
    ]],
  },
  // as Instruções (6.88): nascem no Laboratório, para o militar com conta. "Esta semana" é de todos; o cronograma é da gestão da unidade (a linha) e o painel e o registro, de quem cuida do assunto Instrução
  {
    id: 'instrucoes',
    nome: 'Instruções',
    situacao: () => 'O que estudar e quem leu',
    rota: '/instrucoes',
    icone: GraduationCap,
    ve: (eu) => emLaboratorio() && Boolean(eu.militar),
    itens: [[
      { nome: 'Esta semana', icone: GraduationCap, para: '/instrucoes', exato: true },
      { nome: 'Registrar a instrução de hoje', icone: CalendarCheck, para: '/instrucoes/registrar', ve: (eu) => temAssunto(eu, 'instrucao') },
      { nome: 'Cronograma', icone: CalendarDays, para: '/instrucoes/cronograma', ve: (eu) => 'unidade' in eu && ehGestorNaUnidade(eu) && foraDaConsulta(eu) },
      { nome: 'Painel', icone: PieChart, para: '/instrucoes/painel', ve: (eu) => temAssunto(eu, 'instrucao') },
    ]],
  },
  // o quiz da instrução (6.118): só no Laboratório; o militar entra na sala e quem pode conduzir abre a dela
  {
    id: 'quiz',
    nome: 'Quiz da instrução',
    situacao: () => 'Ao vivo no fim da instrução',
    rota: '/quiz',
    icone: Gauge,
    ve: (eu) => emLaboratorio() && (Boolean(eu.militar) || temAssunto(eu, 'instrucao')),
    itens: [[
      { nome: 'Salas', icone: Gauge, para: '/quiz', exato: true },
      { nome: 'Acervo', icone: Layers, para: '/quiz/acervo', ve: (eu) => temAssunto(eu, 'instrucao') },
      { nome: 'Deficiências', icone: PieChart, para: '/quiz/deficiencias' },
    ]],
  },
  { id: 'minha-ficha', nome: 'Minha ficha', situacao: () => 'Seus dados e o seu telefone', rota: '/minha-ficha', icone: UserRound, ve: () => true, itens: [] },
  // o painel das configurações gerais (entrega 6.26): todos abrem, e cada seção só aparece para quem a vê; as configurações da escala ficam no módulo de escalas
  { id: 'configuracoes', nome: 'Configurações', situacao: () => 'Suas preferências', rota: '/configuracoes', icone: Settings, ve: () => true, itens: [] },
];

const porId = (id: IdModulo) => MODULOS.find((m) => m.id === id)!;
/** O primeiro trecho do endereço de cada tela e o módulo dela (as fichas em /militares dependem da origem). */
const DO_PECULIO = new Set(['peculio']);
const DA_CONFECCAO = new Set(['grade', 'escala-do-mes', 'efetivo-por-dia', 'efetivo-do-dia', 'oficiais', 'voluntariado', 'cotas', 'servicos', 'escalas', 'guarnicoes', 'feriados', 'configuracoes-da-escala', 'militares']);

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
  if (primeiro === 'quiz') return porId('quiz');
  if (primeiro === 'meu-voluntariado' || primeiro === 'minha-escala' || primeiro === 'escalas-da-corporacao') return porId('visualizacao');
  // o modelo de guarnição abre de dentro das configurações da escala (o endereço antigo /configuracoes/modelos-de-guarnicao/:id continua valendo)
  if (primeiro === 'configuracoes') return (caminho.split('/')[2] ?? '').toLowerCase() === 'modelos-de-guarnicao' ? porId('escalas') : porId('configuracoes');
  if (primeiro === 'militares' && busca.de === 'peculio') return porId('peculio');
  if (DO_PECULIO.has(primeiro)) return porId('peculio');
  if (DA_CONFECCAO.has(primeiro)) return porId('escalas');
  return null;
}

/**
 * A carta da tela inicial a que o endereço pertence, para contar os acessos (6.102.2); null na tela inicial e no que não tem carta. É o módulo do endereço, com uma exceção: o Pecúlio
 * Digital (a pesquisa, a consulta e a ficha aberta pela pesquisa) é uma carta à parte do Pecúlio Geral.
 */
export function cartaDoEndereco(caminho: string, busca: Record<string, unknown>): CartaContada | null {
  const [, primeiro = '', segundo = ''] = caminho.toLowerCase().split('/');
  if (primeiro === 'consulta' || (primeiro === 'peculio' && (segundo === 'pesquisar' || (segundo === 'militar' && busca.de === 'pesquisa')))) return 'peculio-digital';
  const id = moduloDoEndereco(caminho, busca)?.id;
  // o quiz só existe no Laboratório, e os acessos são contados no real: não conta (6.118)
  return id && id !== 'quiz' ? id : null;
}
