import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Mes, mesPorExtenso, type EscalaVisivel } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { consultaEscalasVisiveis } from '@/api/visualizacao';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { Label } from '@/componentes/ui/label';
import { EtiquetaDoEstado } from '@/componentes/visualizacao/EtiquetaDoEstado';
import { abaixoDe } from '@/lib/arvore-de-unidades';
import { hoje as hojeDeRecife, mesAtual } from '@/lib/meses';
import { resumoDasRemessas, textoDoResumo } from '@/lib/remessas';
import { rotuloDaUnidade } from '@/lib/rotulo-da-unidade';

export const Route = createFileRoute('/_app/escalas-da-corporacao')({
  validateSearch: (s: Record<string, unknown>): { mes?: string } => ({ mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined }),
  component: EscalasDaCorporacao,
});

/**
 * Escalas (7.5): as escalas do mês que a conta pode ver (a prévia, da unidade dela e das de baixo; a publicada, de toda a corporação), por unidade, cada uma com o estado.
 * Abre filtrada na unidade de lotação da pessoa e nas de baixo; a árvore troca a unidade e "Limpar" mostra todas. No mês que já terminou (6.274), uma linha diz quantas das escalas mostradas já foram remessadas, quantas
 * faltam e o prazo (só aviso), com o filtro "Só as que faltam remessar"; a prévia de um mês terminado leva "Não publicada".
 */
function EscalasDaCorporacao() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const mes = busca.mes ?? mesAtual();
  const escalas = useQuery(consultaEscalasVisiveis(mes));
  const unidades = useQuery(consultaUnidadesDaBusca);
  const [filtro, setFiltro] = useState(eu.lotacao?.id ?? '');
  // com o filtro da lotação ligado, a lista espera a árvore das unidades: sem ela não se sabe o que fica abaixo da lotação, e a lista mostraria só a própria
  const esperandoUnidades = !!filtro && unidades.isPending;
  const doFiltro = filtro ? abaixoDe(unidades.data ?? [], filtro) : null;
  const todas = esperandoUnidades ? [] : (escalas.data ?? []);
  const doFiltroDeUnidade = todas.filter((e) => !doFiltro || doFiltro.has(e.unidadeId));
  // 6.274: a conta é das escalas da unidade do filtro (e das de baixo); o filtro das que faltam só esconde as remessadas, e some com o resumo (mês corrente) ou quando tudo está remessado
  const hoje = hojeDeRecife();
  const resumo = resumoDasRemessas(doFiltroDeUnidade, mes, hoje);
  const [soFaltam, setSoFaltam] = useState(false);
  const faltamAlgumas = !!resumo && resumo.faltam > 0;
  const aMostrar = soFaltam && faltamAlgumas ? doFiltroDeUnidade.filter((e) => e.estado !== 'remessada') : doFiltroDeUnidade;
  // um bloco por unidade (pelo id): duas unidades com a mesma sigla não se juntam, e o título diz de qual é ("1ª SB, em DivOp") quando a sigla se repete
  const porUnidade = new Map<string, EscalaVisivel[]>();
  for (const e of aMostrar) porUnidade.set(e.unidadeId, [...(porUnidade.get(e.unidadeId) ?? []), e]);
  const doMes = aMostrar.map((e) => ({ id: e.unidadeId, sigla: e.unidadeSigla }));
  const tituloDe = (e: EscalaVisivel) => rotuloDaUnidade({ id: e.unidadeId, sigla: e.unidadeSigla }, doMes, unidades.data);

  return (
    <Moldura titulo="Escalas">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="ec-mes">Mês</Label>
          <CampoDeMes id="ec-mes" valor={mes} aoMudar={(m) => { setSoFaltam(false); void navigate({ search: { mes: m } }); }} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ec-unidade">Escalas da unidade</Label>
          <EscolherUnidade id="ec-unidade" rotulo="Escalas da unidade" unidades={unidades.data ?? []} valor={filtro} aoEscolher={setFiltro} permiteLimpar textoVazio="Todas as unidades" textoDoValor={eu.lotacao?.sigla} className="w-64" />
        </div>
      </div>
      {resumo && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className={`text-corpo font-medium ${textoDoResumo(resumo, hoje).atrasado ? 'text-pendencia' : ''}`}>{textoDoResumo(resumo, hoje).texto}</p>
          {faltamAlgumas && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm sm:min-h-0">
              <Checkbox checked={soFaltam} onChange={(e) => setSoFaltam(e.target.checked)} />
              Só as que faltam remessar
            </label>
          )}
        </div>
      )}
      {(escalas.isPending || esperandoUnidades) && <Espera />}
      {escalas.error && <p role="alert" className="text-alerta">{mensagemDe(escalas.error)}</p>}
      {escalas.data && !esperandoUnidades && todas.length === 0 && <p className="max-w-xl text-apagado">{`Nenhuma escala de ${mesPorExtenso(mes)} está aberta para você.`}</p>}
      {escalas.data && todas.length > 0 && doFiltroDeUnidade.length === 0 && <p className="max-w-xl text-apagado">Nenhuma escala desta unidade está aberta para você neste mês. Limpe o filtro para ver as outras.</p>}
      <div className="grid max-w-3xl gap-4">
        {[...porUnidade].map(([unidadeId, lista]) => (
          <section key={unidadeId} aria-label={tituloDe(lista[0]!)} className="grid gap-1.5">
            <h2 className="font-cond text-lg font-semibold">{tituloDe(lista[0]!)}</h2>
            <ul className="divide-y divide-linha rounded-xl border border-linha bg-superficie">
              {lista.map((e) => (
                <li key={e.escalaId}>
                  <Link to="/escalas-da-corporacao/$id" params={{ id: e.escalaId }} search={{ mes, unidade: e.unidadeId }} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-accent">
                    <span className="font-cond text-base font-semibold">{e.nome}</span>
                    <EtiquetaDoEstado estado={e.estado} emRetificacao={e.emRetificacao} naoPublicada={!!resumo} />
                    {e.dosOficiais && <Etiqueta tipo="neutra">Oficiais</Etiqueta>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Moldura>
  );
}
