import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Mes, type MeuServico } from 'contratos';
import { useEffect, useRef, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { consultaMinhasPermutas, consultaMural } from '@/api/permutas';
import { consultaMinhaEscala, consultaProximosServicos } from '@/api/visualizacao';
import { Abas, type Aba, Faixa, MesDaTela } from '@/componentes/minha-escala/Alto';
import { JanelaPermuta } from '@/componentes/minha-escala/JanelaPermuta';
import { Permutas } from '@/componentes/minha-escala/Permutas';
import { Servicos } from '@/componentes/minha-escala/Servicos';
import { permutasPorAlocacao } from '@/componentes/minha-escala/texto';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { hoje, mesAtual } from '@/lib/meses';
import { rotuloDaUnidade } from '@/lib/rotulo-da-unidade';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/_app/minha-escala')({
  validateSearch: (s: Record<string, unknown>): { mes?: string; aba?: 'permutas' } => ({
    mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined,
    aba: s.aba === 'permutas' ? 'permutas' : undefined,
  }),
  component: MinhaEscala,
});

/**
 * Minha escala (7.5, refeita na 6.140.1): a escala do militar da conta e as permutas dele numa tela só, em duas abas.
 * O mês e a aba ficam no endereço. O que espera o aceite do militar conta em qualquer mês; as demais permutas, no mês da tela.
 * 6.318: na aba Serviços, sem `?mes=` no endereço e com o mês de hoje sem nenhum serviço, a tela vai (com `replace`) para o mês do próximo serviço, lido nos próximos serviços da conta. Com `?mes=` no endereço, ou na aba Permutas,
 * ela nunca pula. Só pula com as duas leituras em dia (uma resposta velha do cache não decide): o que o cache diz de dezembro pode já ter mudado.
 */
function MinhaEscala() {
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const mes = busca.mes ?? mesAtual();
  const aba: Aba = busca.aba ?? 'servicos';
  const dados = useQuery(consultaMinhaEscala(mes));
  // o mês de hoje vazio, sem mês no endereço, na aba Serviços: só aí se olha o próximo serviço (a mesma consulta da tela inicial, de modo que o cache serve as duas)
  const mesVazioDeHoje = busca.mes === undefined && aba === 'servicos' && dados.isSuccess && dados.data.servicos.length === 0;
  const proximos = useQuery({ ...consultaProximosServicos(), enabled: mesVazioDeHoje });
  const mesDoProximo = proximos.data?.servicos[0]?.data.slice(0, 7);
  const pularPara = mesVazioDeHoje && !dados.isFetching && !proximos.isFetching && mesDoProximo !== undefined && mesDoProximo > mesAtual() ? mesDoProximo : null;
  useEffect(() => {
    if (pularPara) void navigate({ search: (antes) => ({ ...antes, mes: pularPara }), replace: true });
  }, [pularPara, navigate]);
  const permutas = useQuery(consultaMinhasPermutas(null));
  // duas unidades de mesma sigla entre os serviços do mês se distinguem pela unidade de cima, como na lista de Escalas
  const unidades = useQuery(consultaUnidadesDaBusca);
  const [pedindo, setPedindo] = useState<MeuServico | null>(null);
  // o painel entra pelo lado da aba escolhida (nada ao abrir a tela nem ao trocar de mês)
  const [lado, setLado] = useState<'desliza-esq' | 'desliza-dir' | null>(null);
  const sinoTocou = useRef(false);

  const servicos = dados.data?.servicos ?? [];
  const doMes = servicos.map((s) => ({ id: s.unidadeId, sigla: s.unidadeSigla }));
  const unidadeDe = (s: MeuServico) => rotuloDaUnidade({ id: s.unidadeId, sigla: s.unidadeSigla }, doMes, unidades.data);
  const todas = permutas.data ?? [];
  const esperando = todas.filter((p) => p.esperaVoce);
  const permutasDoMes = todas.filter((p) => p.itens.some((i) => i.data.startsWith(mes)));
  const doMural = useQuery(consultaMural);
  const mural = doMural.data;
  const ofertas = mural?.ofertas ?? [];
  // sem nada a resolver, a aba conta o que é do militar no mês: permutas, ofertas dele e respostas que ainda não viraram permuta
  const doMilitarNoMes = permutasDoMes.length + [...(mural?.minhas ?? []).filter((o) => o.situacao !== 'fechada'), ...(mural?.respostas ?? []).filter((r) => r.situacao !== 'escolhida')].filter((x) => x.servico.data.startsWith(mes)).length;
  const pendentes = esperando.length + ofertas.length;
  const irPara = (para: Aba) => {
    if (para !== aba) setLado(para === 'permutas' ? 'desliza-esq' : 'desliza-dir');
    void navigate({ search: (antes) => ({ ...antes, aba: para === 'permutas' ? 'permutas' : undefined }) });
  };

  return (
    <div className="me">
      <Moldura titulo="Minha escala" contexto={<MesDaTela mes={mes} aoMudar={(m) => {
          setLado(null);
          void navigate({ search: (antes) => ({ ...antes, mes: m }) });
        }} />}>
        {dados.isPending || (mesVazioDeHoje && proximos.isLoading) || pularPara ? (
          <Espera />
        ) : (
          <>
            {aba === 'servicos' && pendentes > 0 && <Faixa aceites={esperando.length} ofertas={ofertas.length} jaTocou={sinoTocou} aoVer={() => irPara('permutas')} />}
            <Abas
              atual={aba}
              aoMudar={irPara}
              abas={[
                { aba: 'servicos', nome: 'Serviços', n: dados.data ? servicos.filter((s) => s.data >= hoje()).length : null, pende: false },
                { aba: 'permutas', nome: 'Permutas', n: permutas.data ? pendentes || doMilitarNoMes : null, pende: pendentes > 0 },
              ]}
            />
            <div className={cn('me-painel', lado)} role="tabpanel" id="me-painel" aria-labelledby={`me-aba-${aba}`} key={`${aba}-${mes}`}>
              {aba === 'servicos' ? (
                <>
                  {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
                  {dados.data && <Servicos mes={mes} servicos={servicos} permutas={permutasPorAlocacao(todas, mural?.minhas)} unidadeDe={unidadeDe} aoPermutar={setPedindo} />}
                </>
              ) : (
                <>
                  {(permutas.isPending || doMural.isPending) && <Espera />}
                  {permutas.data && !doMural.isPending && <Permutas mes={mes} permutas={permutas.data} mural={mural} />}
                </>
              )}
              {permutas.error && <p className="me-nota">Não deu para carregar as suas permutas agora.</p>}
            </div>
          </>
        )}
        {pedindo && <JanelaPermuta servico={pedindo} aoFechar={() => setPedindo(null)} />}
      </Moldura>
    </div>
  );
}
