import { useQueries, useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { somarMeses } from 'contratos';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { consultaBuscaNaGradeDaCorporacao, consultaGradeDaCorporacao } from '@/api/visualizacao';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { Moldura } from '@/componentes/Moldura';
import { BotaoDeBaixo, FiltroDeEquipes, porUnidades } from '@/componentes/grade/FiltrosDaGrade';
import { LegendaDaGrade } from '@/componentes/grade/LegendaDaGrade';
import { TabelaDaGrade, nomeDoGrupo } from '@/componentes/grade/TabelaDaGrade';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { PainelDoDiaVisto } from '@/componentes/visualizacao/PainelDoDiaVisto';
import { afastadoNoMesTodo } from '@/lib/afastamento-na-grade';
import { montarArvore, todosOsNos } from '@/lib/arvore-de-unidades';
import { buscaDaGrade, combinaComAsBuscas, type BuscaDaGrade } from '@/lib/busca-da-grade';
import { mesAtual, mesCurto } from '@/lib/meses';
import { normalizarBusca } from '@/lib/texto';
import { guardarUnidadesDeBaixo, lerUnidadesDeBaixo, type UnidadesDeBaixo } from '@/lib/unidades-de-baixo';
import { useAtrasado } from '@/lib/useAtrasado';
import { useEhCelular } from '@/lib/useEhCelular';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/_app/grade-da-corporacao')({
  // os nomes da busca são os da Grade da Confecção, mais a unidade; a ficha não existe aqui
  validateSearch: (s: Record<string, unknown>): BuscaDaGrade & { unidade?: string } => ({
    ...buscaDaGrade(s),
    ficha: undefined,
    unidade: typeof s.unidade === 'string' && s.unidade ? s.unidade : undefined,
  }),
  component: GradeDaCorporacao,
});

/** A coluna do militar não conta: o PJES e as Diárias não aparecem na Grade da Visualização. */
const SEM_MAXIMOS = { pjes: 0, diarias: 0 };

/** A célula do dia na linha do militar na unidade (o mesmo militar pode ter mais de uma linha); sem linha nessa unidade, a primeira dele. */
const celulaDaLinha = (militarId: string, unidadeId: string, dia: string) =>
  document.querySelector<HTMLElement>(`tr[data-militar="${militarId}"][data-unidade="${unidadeId}"] [data-data="${dia}"]`) ?? document.querySelector<HTMLElement>(`tr[data-militar="${militarId}"] [data-data="${dia}"]`);

/**
 * A Grade da Visualização (6.159): a Grade geral da Confecção só para ver, para toda conta. Unidade e mês, as duas buscas, "Unidades subordinadas", as equipes, o filtro dos afastados, a tela
 * cheia e o painel do dia ao clicar numa célula; sem "Em lote", sem Permutas, sem a ficha ao clicar no nome, sem PJES e Diárias. Só aparece o que a conta pode ver (a API filtra): a prévia
 * marcada, o rascunho fora, o afastamento só como "Afastado". O dia do cabeçalho leva ao Efetivo daquele dia. Abre na lotação da pessoa (sem ela, na primeira unidade da árvore) e no mês corrente.
 */
function GradeDaCorporacao() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const mes = busca.mes ?? mesAtual();
  const unidades = useQuery(consultaUnidadesDaBusca);
  const primeira = useMemo(() => todosOsNos(montarArvore(unidades.data ?? [])).find((n) => !n.passagem)?.id, [unidades.data]);
  const unidadeId = busca.unidade ?? eu.lotacao?.id ?? primeira;
  const trocarMes = (m: string) => void navigate({ search: (s) => ({ ...s, mes: m, militar: undefined, dia: undefined, linha: undefined }) });
  const trocarUnidade = (id: string) => void navigate({ search: (s) => ({ ...s, unidade: id, equipes: undefined, militar: undefined, dia: undefined, linha: undefined }) });
  // "Unidades subordinadas", lembrado por unidade (o mesmo da Grade da Confecção); o botão só aparece onde há unidade abaixo
  const [escolhaDeBaixo, setEscolhaDeBaixo] = useState(() => ({ unidade: unidadeId, valor: unidadeId ? lerUnidadesDeBaixo(unidadeId) : null }));
  const deBaixo: UnidadesDeBaixo = (escolhaDeBaixo.unidade === unidadeId ? escolhaDeBaixo.valor : null) ?? (unidadeId ? lerUnidadesDeBaixo(unidadeId) : { ligado: false, agrupar: 'unidade' });
  const temUnidadesAbaixo = !!unidadeId && (unidades.data ?? []).some((u) => u.maeId === unidadeId);
  function mudarDeBaixo(valor: UnidadesDeBaixo) {
    if (!unidadeId) return;
    guardarUnidadesDeBaixo(unidadeId, valor);
    setEscolhaDeBaixo({ unidade: unidadeId, valor });
    // a linha escolhida pode sair da Grade
    void navigate({ search: (s) => ({ ...s, militar: undefined, dia: undefined, linha: undefined }) });
  }
  const dados = useQuery({
    ...consultaGradeDaCorporacao(unidadeId ?? '', mes, deBaixo.ligado ? deBaixo.agrupar : null),
    enabled: Boolean(unidadeId),
    // ligar o botão ou trocar o agrupamento não apaga a Grade enquanto a nova chega; trocar de unidade ou de mês, sim
    placeholderData: (antes, pedido) => (pedido && pedido.queryKey[1] === unidadeId && pedido.queryKey[2] === mes ? antes : undefined),
  });
  const grade = dados.data;
  const celular = useEhCelular();
  // as equipes que não existem neste mês são descartadas; sem nenhuma válida vale "Todas"
  const equipes = grade ? (busca.equipes ?? []).filter((c) => grade.grupos.some((g) => g.chave === c)) : [];
  const [texto, setTexto] = useState(busca.busca ?? '');
  const [texto2, setTexto2] = useState(busca.busca2 ?? '');
  const procura = normalizarBusca(texto) || normalizarBusca(texto2);
  const porEquipe = grade ? (equipes.length ? grade.grupos.filter((g) => equipes.includes(g.chave)) : grade.grupos) : [];
  // quem não está no mês, pelo texto de cada caixa, 300 ms depois da última tecla (a API pede pelo menos 3 letras ou 4 dígitos)
  const buscado = useAtrasado(texto.trim(), 300);
  const buscado2 = useAtrasado(texto2.trim(), 300);
  const aBuscar = [...new Set([buscado, buscado2].filter((t) => t.length >= 3))];
  const resultados = useQueries({ queries: aBuscar.map((t) => ({ ...consultaBuscaNaGradeDaCorporacao(unidadeId ?? '', mes, t), enabled: !!grade })) });
  const naGrade = new Set(grade?.grupos.flatMap((g) => g.linhas.map((l) => l.militarId)));
  const achados = [...new Map(resultados.flatMap((r) => r.data ?? []).filter((l) => !naGrade.has(l.militarId)).map((l) => [l.militarId, l])).values()];
  const procurando = procura !== '' && (buscado !== texto.trim() || buscado2 !== texto2.trim() || resultados.some((r) => r.isFetching));
  const erroDaBusca = procura ? resultados.find((r) => r.error)?.error : undefined;
  const grupos = procura
    ? [
        ...porEquipe.map((g) => ({ ...g, linhas: g.linhas.filter((l) => combinaComAsBuscas(l, [texto, texto2])) })).filter((g) => g.linhas.length > 0),
        ...(achados.length ? [{ chave: 'busca', nome: 'Achados pela busca', linhas: achados }] : []),
      ]
    : porEquipe;
  const esconderAfastados = busca.esconderAfastados === true;
  const semOsAfastados = esconderAfastados && grade
    ? grupos.map((g) => ({ ...g, linhas: g.linhas.filter((l) => !afastadoNoMesTodo(l.afastamentos, grade.dias.map((x) => x.data))) })).filter((g) => g.linhas.length > 0)
    : grupos;
  // as equipes recolhidas valem enquanto a pessoa está na tela; com busca, tudo o que achou aparece aberto
  const [recolhidas, setRecolhidas] = useState<Set<string>>(() => new Set());
  const alternarRecolhida = (chave: string) =>
    setRecolhidas((antes) => {
      const novo = new Set(antes);
      if (!novo.delete(chave)) novo.add(chave);
      return novo;
    });
  const recolhidasNaTela = procura ? new Set<string>() : recolhidas;
  const escolhida = busca.militar && busca.dia && unidadeId ? { militarId: busca.militar, dia: busca.dia, linha: busca.linha ?? unidadeId } : null;
  const cheia = busca.cheia === true;
  const alternarCheia = () => void navigate({ search: (s) => ({ ...s, cheia: cheia ? undefined : true }) });
  // Esc recolhe a tela cheia; com o painel do dia aberto o Esc é dele
  useEffect(() => {
    if (!cheia) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || escolhida !== null || document.querySelector('[role="dialog"]')) return;
      void navigate({ search: (s) => ({ ...s, cheia: undefined }) });
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [cheia, escolhida, navigate]);
  function alternar(chave: string | undefined) {
    if (!grade) return;
    const ligadas = new Set(equipes);
    if (chave !== undefined) (ligadas.has(chave) ? ligadas.delete(chave) : ligadas.add(chave));
    const nova = chave === undefined ? [] : grade.grupos.filter((g) => ligadas.has(g.chave)).map((g) => g.chave);
    void navigate({ search: (s) => ({ ...s, equipes: nova.length === 0 || nova.length === grade.grupos.length ? undefined : nova }) });
  }
  function buscar(valor: string) {
    setTexto(valor);
    void navigate({ search: (s) => ({ ...s, busca: valor.trim() ? valor : undefined }), replace: true });
  }
  function buscarOutro(valor: string) {
    setTexto2(valor);
    void navigate({ search: (s) => ({ ...s, busca2: valor.trim() ? valor : undefined }), replace: true });
  }
  // ao escolher uma célula, a grade rola só o necessário para ela continuar à vista ao lado do painel (no celular, a linha sobe para logo abaixo do cabeçalho dos dias)
  const militarEscolhido = escolhida?.militarId;
  const diaEscolhido = escolhida?.dia;
  const linhaEscolhida = escolhida?.linha;
  const gradeCarregada = !!grade;
  useEffect(() => {
    if (!militarEscolhido || !diaEscolhido || !linhaEscolhida || !gradeCarregada) return;
    const celula = celulaDaLinha(militarEscolhido, linhaEscolhida, diaEscolhido);
    const caixa = celula?.closest<HTMLElement>('[data-rolagem]');
    const linha = celula?.closest('tr');
    if (celular && caixa && linha) {
      document.querySelector<HTMLElement>('[data-grade]')?.scrollIntoView?.({ block: 'start' });
      const cabecalho = caixa.querySelector('thead')?.getBoundingClientRect().height ?? 0;
      caixa.scrollTo?.({ top: caixa.scrollTop + linha.getBoundingClientRect().top - caixa.getBoundingClientRect().top - cabecalho });
    }
    celula?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  }, [militarEscolhido, diaEscolhido, linhaEscolhida, gradeCarregada, celular]);

  const temAfastados = !!grade && grade.grupos.some((g) => g.linhas.some((l) => l.afastamentos.length > 0));
  return (
    <Moldura
      titulo="Grade"
      tituloOculto={cheia}
      acaoPrincipal={!cheia && grade ? <Button type="button" variant="secundario" onClick={alternarCheia}><Maximize2 aria-hidden />Expandir grade</Button> : undefined}
    >
      {cheia && (
        <section aria-label="Barra da tela cheia" className="flex min-w-0 items-center gap-3">
          <span className="flex shrink-0 items-center overflow-hidden rounded-controle border border-encaixe bg-superficie">
            <Button type="button" variant="discreto" size="icon" className="rounded-none max-md:size-9" aria-label="Mês anterior" onClick={() => trocarMes(somarMeses(mes, -1))}>
              <ChevronLeft aria-hidden />
            </Button>
            <span className="min-w-24 px-2 text-center font-cond text-nome font-semibold max-md:min-w-0 max-md:px-0.5">{mesCurto(mes)}</span>
            <Button type="button" variant="discreto" size="icon" className="rounded-none max-md:size-9" aria-label="Próximo mês" onClick={() => trocarMes(somarMeses(mes, 1))}>
              <ChevronRight aria-hidden />
            </Button>
          </span>
          <span className="min-w-0 flex-1 truncate text-apoio font-medium text-apagado">
            {grade?.grupos.length && equipes.length ? grade.grupos.filter((g) => equipes.includes(g.chave)).map(nomeDoGrupo).join(', ') : porUnidades(grade?.grupos) ? 'Todas as unidades' : 'Todas as equipes'}
            {[texto, texto2].map((t) => t.trim()).filter(Boolean).map((t) => `, "${t}"`).join('')}
          </span>
          <Button type="button" variant="secundario" className="shrink-0 max-md:px-2.5" onClick={alternarCheia}><Minimize2 aria-hidden />Recolher grade</Button>
        </section>
      )}
      {!cheia && (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1.5 max-md:w-full">
              <Label htmlFor="gc-unidade">Unidade</Label>
              <EscolherUnidade id="gc-unidade" rotulo="Unidade" unidades={unidades.data ?? []} valor={unidadeId ?? ''} aoEscolher={trocarUnidade} textoDoValor={unidadeId === eu.lotacao?.id ? eu.lotacao?.sigla : undefined} className="w-56 max-md:w-full max-md:justify-between" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="gc-mes">Mês</Label>
              <CampoDeMes id="gc-mes" valor={mes} aoMudar={trocarMes} />
            </div>
            {grade && (
              <div className="grid gap-1.5 max-md:hidden">
                <Label htmlFor="gc-busca">Buscar militar</Label>
                <Input id="gc-busca" type="search" value={texto} onChange={(e) => buscar(e.target.value)} placeholder="Nome ou matrícula" className="w-56" />
              </div>
            )}
            {grade && (
              <div className="grid gap-1.5 max-md:hidden">
                <Label htmlFor="gc-busca2">Buscar outro militar</Label>
                <Input id="gc-busca2" type="search" value={texto2} onChange={(e) => buscarOutro(e.target.value)} placeholder="Nome ou matrícula" className="w-56" />
              </div>
            )}
          </div>
          {grade && (temUnidadesAbaixo || grade.grupos.length > 1 || temAfastados) && (
            <div className="flex flex-wrap items-end gap-3">
              {temUnidadesAbaixo && <BotaoDeBaixo valor={deBaixo} aoMudar={mudarDeBaixo} />}
              {grade.grupos.length > 1 && <FiltroDeEquipes grupos={grade.grupos} ligadas={equipes} aoAlternar={alternar} />}
              {temAfastados && (
                <label className="flex h-(--altura-controle) cursor-pointer items-center gap-2 text-corpo">
                  <Checkbox checked={esconderAfastados} onChange={(e) => void navigate({ search: (s) => ({ ...s, esconderAfastados: e.target.checked ? true : undefined }) })} />
                  Esconder quem está afastado o mês todo
                </label>
              )}
            </div>
          )}
        </div>
      )}

      {(dados.isPending && (Boolean(unidadeId) || unidades.isPending)) && <Espera />}
      {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
      {erroDaBusca && <p role="alert" className="text-alerta">{mensagemDe(erroDaBusca)}</p>}
      {grade && grade.grupos.length === 0 && grupos.length === 0 && <p className="text-apagado">Ninguém para mostrar neste mês.</p>}
      {grade && grade.grupos.length > 0 && grupos.length === 0 && !procurando && <p className="text-apagado">Ninguém com esse nome nas equipes escolhidas.</p>}
      {grade && grupos.length > 0 && semOsAfastados.length === 0 && <p className="text-apagado">Ninguém para mostrar: todos estão afastados o mês todo.</p>}
      {grade && unidadeId && semOsAfastados.length > 0 && (
        <div className={cn('grid items-start gap-4', escolhida && 'lg:grid-cols-[minmax(0,1fr)_380px]')}>
          {/* no celular o painel do dia cobre a tela: a grade atrás fica inerte */}
          <div data-grade inert={celular && !!escolhida} className="min-w-0 overflow-hidden rounded-xl border border-linha bg-superficie">
            <LegendaDaGrade grupos={semOsAfastados} />
            <TabelaDaGrade
              grade={grade}
              grupos={semOsAfastados}
              maximos={SEM_MAXIMOS}
              semColunasFinais
              escolhida={escolhida}
              aoEscolher={(militar, dia, unidade) => void navigate({ search: (s) => ({ ...s, militar, dia, linha: unidade === unidadeId ? undefined : unidade }) })}
              linkDoDia={(data, n, conteudo) => (
                <Link
                  to="/efetivo-da-corporacao"
                  search={{ dia: data, unidade: unidadeId }}
                  aria-label={`Ver o efetivo do dia ${n}`}
                  className="block w-full rounded px-px py-0.5 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tinta"
                >
                  {conteudo}
                </Link>
              )}
              recolhidas={recolhidasNaTela}
              aoAlternar={alternarRecolhida}
              cheia={cheia}
            />
          </div>
          {escolhida && (
            <PainelDoDiaVisto
              key={`${escolhida.linha}|${escolhida.militarId}|${escolhida.dia}`}
              unidadeId={escolhida.linha}
              militarId={escolhida.militarId}
              data={escolhida.dia}
              aoFechar={() => {
                void navigate({ search: (s) => ({ ...s, militar: undefined, dia: undefined, linha: undefined }) });
                // o foco volta à célula que abriu o painel
                setTimeout(() => celulaDaLinha(escolhida.militarId, escolhida.linha, escolhida.dia)?.focus(), 0);
              }}
            />
          )}
        </div>
      )}
    </Moldura>
  );
}
