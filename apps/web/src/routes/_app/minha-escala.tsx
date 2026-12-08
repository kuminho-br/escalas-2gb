import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Mes, type MeuServico } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { consultaMinhasPermutas } from '@/api/permutas';
import { consultaMinhaEscala } from '@/api/visualizacao';
import { Abas, type Aba, Faixa, MesDaTela } from '@/componentes/minha-escala/Alto';
import { Servicos } from '@/componentes/minha-escala/Servicos';
import { permutasPorAlocacao } from '@/componentes/minha-escala/texto';
import { Moldura } from '@/componentes/Moldura';
import { MinhasPermutas } from '@/componentes/permutas/MinhasPermutas';
import { PedirPermuta } from '@/componentes/permutas/PedirPermuta';
import { Espera } from '@/componentes/resposta/Espera';
import { hoje, mesAtual } from '@/lib/meses';
import { rotuloDaUnidade } from '@/lib/rotulo-da-unidade';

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
 */
function MinhaEscala() {
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  const mes = busca.mes ?? mesAtual();
  const aba: Aba = busca.aba ?? 'servicos';
  const dados = useQuery(consultaMinhaEscala(mes));
  const permutas = useQuery(consultaMinhasPermutas(null));
  // duas unidades de mesma sigla entre os serviços do mês se distinguem pela unidade de cima, como na lista de Escalas
  const unidades = useQuery(consultaUnidadesDaBusca);
  const [pedindo, setPedindo] = useState<MeuServico | null>(null);

  const servicos = dados.data?.servicos ?? [];
  const doMes = servicos.map((s) => ({ id: s.unidadeId, sigla: s.unidadeSigla }));
  const unidadeDe = (s: MeuServico) => rotuloDaUnidade({ id: s.unidadeId, sigla: s.unidadeSigla }, doMes, unidades.data);
  const todas = permutas.data ?? [];
  const esperando = todas.filter((p) => p.esperaVoce);
  const permutasDoMes = todas.filter((p) => p.itens.some((i) => i.data.startsWith(mes)));
  const irPara = (para: Aba) => void navigate({ search: (antes) => ({ ...antes, aba: para === 'permutas' ? 'permutas' : undefined }) });

  return (
    <div className="me">
      <Moldura titulo="Minha escala" contexto={<MesDaTela mes={mes} aoMudar={(m) => void navigate({ search: (antes) => ({ ...antes, mes: m }) })} />}>
        {dados.isPending ? (
          <Espera />
        ) : (
          <>
            {aba === 'servicos' && esperando.length > 0 && <Faixa esperando={esperando.length} aoVer={() => irPara('permutas')} />}
            <Abas
              atual={aba}
              aoMudar={irPara}
              abas={[
                { aba: 'servicos', nome: 'Serviços', n: dados.data ? servicos.filter((s) => s.data >= hoje()).length : null, pende: false },
                { aba: 'permutas', nome: 'Permutas', n: permutas.data ? esperando.length || permutasDoMes.length : null, pende: esperando.length > 0 },
              ]}
            />
            <div className="me-painel" role="tabpanel" id="me-painel" aria-labelledby={`me-aba-${aba}`} key={`${aba}-${mes}`}>
              {aba === 'servicos' ? (
                <>
                  {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
                  {dados.data && <Servicos mes={mes} servicos={servicos} permutas={permutasPorAlocacao(todas)} unidadeDe={unidadeDe} aoPermutar={setPedindo} />}
                </>
              ) : (
                <>
                  {permutas.isPending && <Espera />}
                  {permutasDoMes.length > 0 && <MinhasPermutas permutas={permutasDoMes} />}
                </>
              )}
              {permutas.error && <p className="me-nota">Não deu para carregar as suas permutas agora.</p>}
            </div>
          </>
        )}
        {pedindo && <PedirPermuta servico={pedindo} aoFechar={() => setPedindo(null)} />}
      </Moldura>
    </div>
  );
}
