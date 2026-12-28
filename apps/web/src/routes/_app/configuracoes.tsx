import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import type { ItemCatalogo } from 'contratos';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaCatalogo, editarNoCatalogo, incluirNoCatalogo, type Catalogo } from '@/api/configuracoes';
import { ehAdministrador, ehMilitarComum } from '@/api/eu';
import { AnimacaoDeEntrada } from '@/componentes/configuracoes/AnimacaoDeEntrada';
import { SomEVibracao } from '@/componentes/configuracoes/SomEVibracao';
import { TemaDaConta } from '@/componentes/configuracoes/TemaDaConta';
import { FuncoesDoMilitar } from '@/componentes/configuracoes/FuncoesDoMilitar';
import { ImagensDosModulos } from '@/componentes/configuracoes/ImagensDosModulos';
import { ListasDoEse } from '@/componentes/configuracoes/ListasDoEse';
import { ModulosEmEvidencia } from '@/componentes/configuracoes/ModulosEmEvidencia';
import { Postos } from '@/componentes/configuracoes/Postos';
import { QuemVeOQue } from '@/componentes/configuracoes/QuemVeOQue';
import { SituacaoDosModulos } from '@/componentes/configuracoes/SituacaoDosModulos';
import { SituacoesDoMilitar } from '@/componentes/configuracoes/SituacoesDoMilitar';
import { TrafegoDoBanco } from '@/componentes/configuracoes/TrafegoDoBanco';
import { TravasDaUnidade } from '@/componentes/configuracoes/TravasDaUnidade';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { PainelComMenu } from '@/componentes/PainelComMenu';
import { TabsContent } from '@/componentes/ui/tabs';
import { ABA_DOS_MODELOS, ABAS_DA_ESCALA, ABAS_GERAIS as ABAS, secoesDasConfiguracoes, type AbaDaEscala, type AbaGeral as Aba } from '@/lib/configuracoes';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';

/** As seções que saíram daqui para o módulo Estrutura: o endereço antigo leva a elas. */
const DA_ESTRUTURA = { estrutura: 'arvore', 'tipos-de-unidade': 'tipos-de-unidade' } as const;
export const Route = createFileRoute('/_app/configuracoes')({
  // as abas da escala só passam pela validação para o beforeLoad levar o endereço antigo (/configuracoes?aba=regras…) ao lugar novo
  // as abas da escala e as da estrutura só passam pela validação para o beforeLoad levar o endereço antigo (/configuracoes?aba=regras…) ao lugar novo
  validateSearch: (s: Record<string, unknown>): { aba?: Aba | AbaDaEscala | keyof typeof DA_ESTRUTURA | typeof ABA_DOS_MODELOS } => ({ aba: [...ABAS, ...ABAS_DA_ESCALA, ABA_DOS_MODELOS, ...Object.keys(DA_ESTRUTURA)].find((a) => a === s.aba) as never }),
  beforeLoad: ({ search }) => {
    // 6.291: a aba dos modelos de guarnição virou o item "Modelos de guarnição" do menu da Confecção
    if (search.aba === ABA_DOS_MODELOS) throw redirect({ to: '/guarnicoes', replace: true });
    const daEscala = ABAS_DA_ESCALA.find((a) => a === search.aba);
    if (daEscala) throw redirect({ to: '/configuracoes-da-escala', search: { aba: daEscala }, replace: true });
    const daEstrutura = search.aba && search.aba in DA_ESTRUTURA ? DA_ESTRUTURA[search.aba as keyof typeof DA_ESTRUTURA] : undefined;
    if (daEstrutura) throw redirect({ to: '/estrutura', search: { aba: daEstrutura }, replace: true });
    if (search.aba === 'enquetes') throw redirect({ to: '/destaques/enquetes', replace: true });
  },
  component: Configuracoes,
});

/**
 * O painel das configurações gerais (entrega 6.26), aberto pelo cartão da tela inicial. Cada seção só aparece para quem a vê: o militar comum
 * muda só as próprias preferências; quem tem nível de acesso vê a Estrutura e os catálogos (o administrador os altera); o administrador também
 * cuida dos tipos de unidade e de "Quem vê o quê". As configurações da escala ficam no módulo de escalas.
 */
function Configuracoes() {
  const { eu } = Route.useRouteContext();
  const admin = ehAdministrador(eu);
  const comNivel = !ehMilitarComum(eu);
  // as seções que esta pessoa vê; o endereço de uma que ela não vê abre as preferências
  const secoes = secoesDasConfiguracoes(eu);
  const pedida = Route.useSearch().aba;
  const aba: Aba = secoes.find((x) => x.valor === pedida)?.valor ?? 'preferencias';
  const navigate = Route.useNavigate();

  return (
    <Moldura titulo="Configurações">
      <PainelComMenu secoes={secoes} valor={aba} rotulo="Seção das configurações" aoEscolher={(v) => void (v === 'enquetes' ? navigate({ to: '/destaques/enquetes' }) : navigate({ search: { aba: ABAS.find((a) => a === v) }, replace: true }))}>
        <TabsContent value="preferencias">
          <TemaDaConta />
          <AnimacaoDeEntrada />
          <SomEVibracao />
        </TabsContent>
        {comNivel && (
          <TabsContent value="postos">
            <Postos podeEditar={admin} />
          </TabsContent>
        )}
        {comNivel && (
          <TabsContent value="funcoes">
            <FuncoesDoMilitar podeEditar={admin} />
          </TabsContent>
        )}
        {comNivel && (
          <TabsContent value="situacoes">
            <SituacoesDoMilitar podeEditar={admin} />
          </TabsContent>
        )}
        {admin && (
          <TabsContent value="ese">
            <ListasDoEse podeEditar={admin} />
          </TabsContent>
        )}
        {comNivel && (
          <TabsContent value="tipos">
            <ListaDoCatalogo catalogo="tipos-afastamento" rotuloNovo="Novo tipo de afastamento" podeEditar={admin} />
          </TabsContent>
        )}
        {comNivel && (
          <TabsContent value="travas">
            <TravasDaUnidade unidadeId={eu.unidade.id} />
          </TabsContent>
        )}
        {admin && (
          <TabsContent value="quem-ve-o-que">
            <QuemVeOQue />
          </TabsContent>
        )}
        {admin && (
          <TabsContent value="trafego">
            <TrafegoDoBanco />
          </TabsContent>
        )}
        {admin && (
          <TabsContent value="modulos">
            <SituacaoDosModulos />
          </TabsContent>
        )}
        {secoes.some((x) => x.valor === 'evidencias') && (
          <TabsContent value="evidencias">
            <ModulosEmEvidencia unidadeId={eu.unidade.id} sigla={eu.unidade.sigla} />
          </TabsContent>
        )}
        {secoes.some((x) => x.valor === 'imagens') && (
          <TabsContent value="imagens">
            <ImagensDosModulos unidadeId={eu.unidade.id} sigla={eu.unidade.sigla} />
          </TabsContent>
        )}
      </PainelComMenu>
    </Moldura>
  );
}

function ListaDoCatalogo({ catalogo, rotuloNovo, podeEditar }: { catalogo: Catalogo; rotuloNovo: string; podeEditar: boolean }) {
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery(consultaCatalogo(catalogo));
  const [novo, setNovo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  // os desativados ficam escondidos (6.79); a caixa vem desmarcada a cada visita, sem lembrança
  const [mostrarDesativados, setMostrarDesativados] = useState(false);
  const desativadosNaLista = data?.filter((i) => !i.ativo).length ?? 0;
  // sem desativados a caixa some; ao voltar a haver, ela volta desmarcada
  useEffect(() => {
    if (desativadosNaLista === 0) setMostrarDesativados(false);
  }, [desativadosNaLista]);
  // 6.314 (item 37): desativar tira o item da lista (com a caixa desmarcada) e o botão em que o foco estava some: o foco vai para o botão do item seguinte, ou do anterior se era o último, ou para a caixa se a lista esvaziou
  const caixa = useRef<HTMLInputElement>(null);
  const botoes = useRef(new Map<string, HTMLButtonElement>());
  const focoDepois = useRef<string | 'caixa' | null>(null);
  useEffect(() => {
    const alvo = focoDepois.current === 'caixa' ? caixa.current : focoDepois.current ? botoes.current.get(focoDepois.current) : null;
    if (!alvo) return;
    focoDepois.current = null;
    // quem foi para outro lugar enquanto a lista relia (um campo, outro botão) fica onde está: o foco só vem se ele se perdeu com o botão que sumiu
    if (document.activeElement && document.activeElement !== document.body) return;
    alvo.focus();
  }, [data]);

  async function executar(acao: () => Promise<unknown>) {
    setErro(null);
    try {
      await acao();
      await queryClient.invalidateQueries({ queryKey: ['catalogo', catalogo] });
      return true;
    } catch (e) {
      setErro(mensagemDe(e));
      return false;
    }
  }

  async function incluir(e: FormEvent) {
    e.preventDefault();
    if (await executar(() => incluirNoCatalogo(catalogo, novo))) setNovo('');
  }

  if (isPending) return <Espera className="py-6" />;
  if (error) return <p role="alert" className="py-6 text-alerta">{mensagemDe(error)}</p>;

  const desativados = data.filter((i) => !i.ativo).length;
  const itens = mostrarDesativados ? data : data.filter((i) => i.ativo);
  /** Salva a mudança de um item; ao desativar um item que vai sair da lista, diz antes para onde o foco vai. */
  async function salvarItem(item: ItemCatalogo, dados: { nome?: string; ativo?: boolean }) {
    const saiDaLista = dados.ativo === false && !mostrarDesativados;
    if (saiDaLista) {
      const i = itens.findIndex((x) => x.id === item.id);
      focoDepois.current = itens[i + 1]?.id ?? itens[i - 1]?.id ?? 'caixa';
    }
    const ok = await executar(() => editarNoCatalogo(catalogo, item.id, dados));
    if (!ok) focoDepois.current = null;
    return ok;
  }
  return (
    <div className="max-w-xl rounded-xl border border-linha bg-superficie">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-linha px-4 py-3">
        <p className="text-sm text-apagado">
          Lista do sistema todo. {podeEditar ? 'Desativar tira da lista de escolha, mas mantém nos registros antigos.' : 'Só o administrador altera.'}
        </p>
        {desativados > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox ref={caixa} checked={mostrarDesativados} onChange={(e) => setMostrarDesativados(e.target.checked)} />
            {mostrarDesativados ? 'Mostrar os desativados' : `Mostrar os desativados (${desativados})`}
          </label>
        )}
      </div>
      <ul className="divide-y divide-linha">
        {itens.length === 0 && data.length > 0 && <li className="px-4 py-3 text-sm text-apagado">Nenhum tipo ativo. Marque “Mostrar os desativados” para ver os outros.</li>}
        {itens.map((item) => (
          <ItemDoCatalogo key={item.id} item={item} podeEditar={podeEditar} aoSalvar={(dados) => salvarItem(item, dados)} botaoDeAtivar={(el) => (el ? botoes.current.set(item.id, el) : botoes.current.delete(item.id))} />
        ))}
      </ul>
      {podeEditar && (
        <form onSubmit={incluir} className="flex items-end gap-2 border-t border-linha px-4 py-3">
          <div className="grid flex-1 gap-1.5">
            <Label htmlFor={`novo-${catalogo}`}>{rotuloNovo}</Label>
            <Input id={`novo-${catalogo}`} value={novo} onChange={(e) => setNovo(e.target.value)} />
          </div>
          <Button type="submit" disabled={!novo.trim()}>
            Incluir
          </Button>
        </form>
      )}
      {erro && <p role="alert" className="px-4 pb-3 text-sm text-alerta">{erro}</p>}
    </div>
  );
}

function ItemDoCatalogo({ item, podeEditar, aoSalvar, botaoDeAtivar }: { item: ItemCatalogo; podeEditar: boolean; aoSalvar: (d: { nome?: string; ativo?: boolean }) => Promise<boolean>; botaoDeAtivar: (el: HTMLButtonElement | null) => void }) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(item.nome);

  async function renomear(e: FormEvent) {
    e.preventDefault();
    if (await aoSalvar({ nome })) setEditando(false);
  }

  if (editando) {
    return (
      <li className="px-4 py-2">
        <form onSubmit={renomear} className="flex items-center gap-2">
          <Input aria-label={`Novo nome de ${item.nome}`} value={nome} onChange={(e) => setNome(e.target.value)} autoFocus />
          <Button type="submit" size="sm">Salvar</Button>
          <Button type="button" size="sm" variant="discreto" onClick={() => setEditando(false)}>Cancelar</Button>
        </form>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <span className={item.ativo ? '' : 'text-apagado'}>{item.nome}</span>
      {!item.ativo && <span className="rounded bg-muted px-1.5 text-xs text-apagado">desativado</span>}
      {podeEditar && (
        <span className="ml-auto flex gap-1">
          <Button size="sm" variant="discreto" onClick={() => setEditando(true)}>Renomear</Button>
          <Button ref={botaoDeAtivar} size="sm" variant="discreto" onClick={() => void aoSalvar({ ativo: !item.ativo })}>
            {item.ativo ? 'Desativar' : 'Reativar'}
          </Button>
        </span>
      )}
    </li>
  );
}
