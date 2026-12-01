import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import type { ItemDoPeculio } from 'contratos';
import { CalendarClock, IdCard, Mail, Phone, TriangleAlert, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { alcancePadraoDoPeculio, alcancesDoPeculio } from '@/api/eu';
import { atualizarPeculio, consultaPeculio, podeCadastrarMilitar, unidadeDoPeculio } from '@/api/peculio';
import { EtiquetaDeDado } from '@/componentes/EtiquetaDeDado';
import { ImportarPlanilha } from '@/componentes/ImportarPlanilha';
import { PlaquinhaQueCopia } from '@/componentes/PlaquinhaQueCopia';
import { NovoMilitar } from '@/componentes/militares/NovoMilitar';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Selecao } from '@/componentes/Selecao';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { abaixoDe, type UnidadeDaArvore } from '@/lib/arvore-de-unidades';
import { dataBr, mesAtual } from '@/lib/meses';
import { correspondeABusca, normalizarBusca } from '@/lib/texto';
import { cn } from '@/lib/utils';
import { classeItemEscolhido } from '@/componentes/ListaDetalhe';
import { Moldura } from '@/componentes/Moldura';
import { ListaDeMilitares } from '@/componentes/peculio/ListaDeMilitares';
import { Espera } from '@/componentes/resposta/Espera';

export const Route = createFileRoute('/_app/peculio')({
  component: Peculio,
});

const CHAVE_DAS_DE_BAIXO = 'peculio:incluir-as-de-baixo';

/** "Incluir as unidades de baixo" começa ligado; a última escolha da pessoa fica lembrada no navegador (sem armazenamento, liga). */
function lembradoIncluirAsDeBaixo(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_DAS_DE_BAIXO) !== 'nao';
  } catch {
    return true;
  }
}

/**
 * O Pecúlio da unidade (parte do Pecúlio Geral): os militares da unidade do usuário e, se ele quiser, das de baixo (o 2º GB para quem cuida do pessoal),
 * com a busca e o filtro por lotação. Os aniversários têm tela própria. Clicar num militar abre a ficha dele (cada bloco é editado pelo seu dono).
 */
function Peculio() {
  const { eu } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // "Pecúlio de" (6.93.1): a pessoa pode cuidar do Pecúlio de mais de uma árvore (a da hierarquia e as das competências); vem marcado o maior alcance que contém a unidade de trabalho
  const alcances = useMemo(() => alcancesDoPeculio(eu, eu.unidade), [eu]);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const alcance = alcances.find((a) => a.unidadeId === escolhida) ?? alcancePadraoDoPeculio(alcances, eu.unidade);
  const unidade = alcance ? { id: alcance.unidadeId, sigla: alcance.sigla } : unidadeDoPeculio(eu);
  const mes = mesAtual();
  const [incluirAsDeBaixo, setIncluirAsDeBaixo] = useState(lembradoIncluirAsDeBaixo);
  // o alcance "só a unidade" não traz as de baixo: o interruptor fica desligado e travado
  const comAsDeBaixo = incluirAsDeBaixo && (alcance?.incluiAbaixo ?? true);
  const lista = useQuery(consultaPeculio(unidade.id, mes, comAsDeBaixo));
  const mudarIncluirAsDeBaixo = (ligado: boolean) => {
    setIncluirAsDeBaixo(ligado);
    setLimite(100);
    // a lotação escolhida some da árvore ao desligar; ao religar o filtro recomeça em "Todas", e não volta à de antes
    setLotacao('');
    try {
      window.localStorage.setItem(CHAVE_DAS_DE_BAIXO, ligado ? 'sim' : 'nao');
    } catch {
      /* sem armazenamento: a escolha vale só até sair da tela */
    }
  };
  const [busca, setBusca] = useState('');
  const [lotacao, setLotacao] = useState('');
  // "Só com pendência de cadastro" (6.78): vem desmarcada a cada visita, sem lembrança no navegador
  const [soComPendencia, setSoComPendencia] = useState(false);
  const [novo, setNovo] = useState(false);
  // a lista aparece de 100 em 100 (a busca e o filtro olham a lista inteira); mudar o filtro volta aos 100 primeiros
  const [limite, setLimite] = useState(100);
  // o filtro "Lotação" é a árvore (6.45): a unidade do Pecúlio e as de baixo, como a pessoa as tem; a lotação de alguém da lista que não está
  // na árvore dela (uma unidade encerrada, por exemplo) entra debaixo da unidade do Pecúlio: nunca falta no filtro, e filtrar pela de cima a pega
  const unidadesDoFiltro = useMemo(() => {
    const conhecidas = new Map<string, UnidadeDaArvore>([...eu.unidades, ...eu.unidadesSoConsulta].map((u) => [u.id, u]));
    // a unidade do alcance pode não estar entre as de trabalho (a dona do 2º GB, numa seção de baixo): entra pela sigla
    if (!conhecidas.has(unidade.id)) conhecidas.set(unidade.id, { id: unidade.id, sigla: unidade.sigla, maeId: null });
    // com o interruptor desligado só a unidade do Pecúlio está na lista (as de baixo não aparecem como opção)
    const daUnidade = comAsDeBaixo ? abaixoDe([...conhecidas.values()], unidade.id) : new Set([unidade.id]);
    const doFiltro = [...conhecidas.values()].filter((u) => daUnidade.has(u.id));
    for (const m of lista.data?.militares ?? []) {
      if (!doFiltro.some((u) => u.id === m.lotacaoId)) doFiltro.push({ id: m.lotacaoId, sigla: m.lotacao, maeId: m.lotacaoId === unidade.id ? null : unidade.id });
    }
    return doFiltro;
  }, [eu.unidades, eu.unidadesSoConsulta, unidade.id, unidade.sigla, lista.data, comAsDeBaixo]);
  // o filtro só vale enquanto a unidade escolhida está na árvore: ao trocar de unidade no Topo, ele volta a "Todas" em vez de esvaziar a lista
  const filtro = unidadesDoFiltro.some((u) => u.id === lotacao) ? lotacao : '';
  const filtrados = useMemo(() => {
    const b = normalizarBusca(busca);
    // escolher um nó filtra por ele e pelas unidades de baixo
    const doNo = filtro ? abaixoDe(unidadesDoFiltro, filtro) : null;
    return (lista.data?.militares ?? []).filter(
      (m) => (!doNo || doNo.has(m.lotacaoId)) && (!soComPendencia || m.pendencias.length > 0) && (!b || correspondeABusca(`${m.nomeGuerra} ${m.nomeCompleto ?? ''} ${m.matricula}`, busca)),
    );
  }, [lista.data, busca, filtro, unidadesDoFiltro, soComPendencia]);
  // com texto na busca e um resultado só, ele fica em destaque e o Enter abre a ficha (a ficha nunca abre sozinha)
  const unico = busca.trim() !== '' && filtrados.length === 1 ? filtrados[0]! : null;

  return (
    <Moldura
      titulo="Pecúlio da unidade"
      acaoPrincipal={
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2">
                <Checkbox id="so-com-pendencia" checked={soComPendencia} onChange={(e) => { setSoComPendencia(e.target.checked); setLimite(100); }} />
                <Label htmlFor="so-com-pendencia">Só com pendência de cadastro</Label>
              </div>
              {/* a importação é de quem cuida do pessoal (nível acima das seções), a mesma regra do cadastro de militar novo */}
              {podeCadastrarMilitar(eu) && <ImportarPlanilha cadastro="peculio" rotulo="o Pecúlio" unidadeId={unidade.id} destino={unidade.sigla} aoConcluir={() => atualizarPeculio(queryClient)} />}
              {podeCadastrarMilitar(eu) && (
                <Button onClick={() => setNovo(true)}>
                  <UserPlus aria-hidden />
                  Novo militar
                </Button>
              )}
              {novo && <NovoMilitar eu={eu} aoFechar={() => setNovo(false)} />}
            </div>
        </>
      }
    >

      {/* os controles ficam sempre na tela: ao mudar "Incluir as unidades de baixo" só a lista espera a resposta (a caixa não some, e o foco do teclado fica nela) */}
      <div className="mt-6 grid gap-3">
        {alcances.length > 1 && (
          <div className="grid max-w-xs gap-1">
            <Label htmlFor="peculio-de" className="text-xs text-apagado">Pecúlio de</Label>
            <Selecao id="peculio-de" value={alcance?.unidadeId ?? ''} onChange={(e) => { setEscolhida(e.target.value); setLotacao(''); setLimite(100); }}>
              {alcances.map((a) => <option key={a.unidadeId} value={a.unidadeId}>{a.sigla}</option>)}
            </Selecao>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-[1fr_14rem]">
          <div className="grid gap-1">
            <Label htmlFor="busca-peculio" className="sr-only">Buscar por nome ou matrícula</Label>
            <Input
              id="busca-peculio"
              placeholder="Buscar por nome ou matrícula"
              value={busca}
              onChange={(e) => { setBusca(e.target.value); setLimite(100); }}
              className="bg-superficie"
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !unico) return;
                e.preventDefault();
                void navigate({ to: '/peculio/militar/$id', params: { id: unico.militarId }, search: {} });
              }}
            />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="filtro-lotacao" className="text-xs text-apagado">Lotação</Label>
            <EscolherUnidade id="filtro-lotacao" rotulo="Lotação" unidades={unidadesDoFiltro} valor={filtro} aoEscolher={(id) => { setLotacao(id); setLimite(100); }} permiteLimpar textoVazio="Todas" />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-apoio text-apagado">{lista.data ? `${filtrados.length > limite ? `Mostrando ${limite} de ${filtrados.length}` : `${filtrados.length} de ${lista.data.militares.length}`} militares` : ''}</p>
          {/* ligado: a unidade e as de baixo; desligado: só quem está lotado direto nela (a lembrança fica no navegador) */}
          <div className="flex items-center gap-2">
            <Checkbox id="incluir-as-de-baixo" checked={comAsDeBaixo} disabled={alcance?.incluiAbaixo === false} onChange={(e) => mudarIncluirAsDeBaixo(e.target.checked)} />
            <Label htmlFor="incluir-as-de-baixo">Incluir as unidades de baixo</Label>
          </div>
        </div>
        {lista.isPending && <Espera />}
        {lista.error && <p role="alert" className="text-alerta">{mensagemDe(lista.error)}</p>}
        {lista.data && (
        <ListaDeMilitares rotulo="Militares do Pecúlio">
          {filtrados.slice(0, limite).map((m) => <ItemDoPeculioNaLista key={m.militarId} m={m} destaque={m.militarId === unico?.militarId} />)}
          {lista.data.militares.length > 0 && filtrados.length === 0 && soComPendencia && <li className="p-4 text-apagado">Nenhum militar com pendência de cadastro.</li>}
          {lista.data.militares.length === 0 && (
            <li className="p-4 text-apagado">
              {comAsDeBaixo
                ? 'Nenhum militar lotado. Cadastre com "Novo militar" ou use "Importar".'
                : `Nenhum militar lotado direto em ${unidade.sigla}. Ligue "Incluir as unidades de baixo".`}
            </li>
          )}
        </ListaDeMilitares>
        )}
        {lista.data && filtrados.length > limite && (
          <div><Button type="button" variant="secundario" onClick={() => setLimite((n) => n + 100)}>Mostrar mais</Button></div>
        )}
      </div>
    </Moldura>
  );
}

/**
 * A ficha de um militar na lista do Pecúlio. O `<li>` é o cartão; o link para a ficha cobre só a parte de cima (posto, nome de guerra, ⚠, lotação e nome completo), e as plaquinhas
 * que copiam (matrícula, telefone e e-mail) ficam abaixo, fora do link: clicar numa plaquinha copia e nunca abre a ficha (6.78). O destaque e o Enter do resultado único são do link.
 */
function ItemDoPeculioNaLista({ m, destaque }: { m: ItemDoPeculio; destaque: boolean }) {
  return (
    <li className={cn('hover:bg-accent', destaque && classeItemEscolhido)}>
      <Link
        to="/peculio/militar/$id"
        params={{ id: m.militarId }}
        search={{}}
        aria-current={destaque ? 'true' : undefined}
        className="grid gap-0.5 px-4 pt-3"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-cond text-apoio text-apagado">{m.posto}</span>
          <span className="font-cond text-base font-semibold">{m.nomeGuerra}</span>
          {m.pendencias.length > 0 && <TriangleAlert className="size-4 text-pendencia" role="img" aria-label={`Cadastro incompleto: ${m.pendencias.join('; ')}`} />}
          <span className="ml-auto rounded-md border border-linha px-2 font-cond text-apoio font-medium">{m.lotacao}</span>
        </span>
        {m.nomeCompleto && <span className="text-corpo leading-[22px] text-tinta">{m.nomeCompleto}</span>}
      </Link>
      <div className="flex flex-wrap gap-1.5 px-4 pt-1 pb-3">
        <PlaquinhaQueCopia icone={IdCard} rotulo="matrícula">{m.matricula}</PlaquinhaQueCopia>
        {m.telefone ? <PlaquinhaQueCopia icone={Phone} rotulo="telefone">{m.telefone}</PlaquinhaQueCopia> : <EtiquetaDeDado icone={Phone} falta>Sem telefone</EtiquetaDeDado>}
        {m.email ? <PlaquinhaQueCopia icone={Mail} rotulo="e-mail">{m.email}</PlaquinhaQueCopia> : <EtiquetaDeDado icone={Mail} falta>Sem e-mail</EtiquetaDeDado>}
        {m.lotacaoAPartirDe && <EtiquetaDeDado icone={CalendarClock}>{`Lotação a partir de ${dataBr(m.lotacaoAPartirDe)}`}</EtiquetaDeDado>}
      </div>
    </li>
  );
}
