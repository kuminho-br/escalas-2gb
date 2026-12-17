import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { ESTADOS_DO_PAINEL, Mes } from 'contratos';
import { Network } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { ehMilitarComum } from '@/api/eu';
import { consultaPainelDoMes } from '@/api/painel-do-mes';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { Moldura } from '@/componentes/Moldura';
import { DetalheDoDia } from '@/componentes/painel-do-mes/DetalheDoDia';
import { Filtros } from '@/componentes/painel-do-mes/Filtros';
import { Frase } from '@/componentes/painel-do-mes/Frase';
import { Grafico } from '@/componentes/painel-do-mes/Grafico';
import { Lista } from '@/componentes/painel-do-mes/Lista';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Label } from '@/componentes/ui/label';
import { listaComE } from '@/lib/escala';
import { lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { mesAtual } from '@/lib/meses';
import {
  chavesLigadas, colunasDoModo, fraseDoMes, guardarPreferencias, guarnicaoDoSeletor, itensDoModo, lerPreferencias, nomeDoMes, referenciaDoMes, totaisPorItem, totalDoMes,
  type ItemDoPainel, type PreferenciasDoPainel,
} from '@/lib/painel-do-mes';
import { guardarUnidadesDeBaixo, lerUnidadesDeBaixo } from '@/lib/unidades-de-baixo';
import { useEhTelaLarga } from '@/lib/useEhTelaLarga';

export const Route = createFileRoute('/_app/painel-do-mes')({
  validateSearch: (s: Record<string, unknown>): { mes?: string } => ({ mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined }),
  component: TelaDoPainelDoMes,
});

/** O Painel do mês das escalas (6.139): em que dias de serviço há muito trabalho lançado e em que dias há pouco. Só lê. */
function TelaDoPainelDoMes() {
  const { eu } = Route.useRouteContext();
  const busca = Route.useSearch();
  const navigate = Route.useNavigate();
  // o mês acompanha o da Grade, como a Escala do mês (6.89): o lembrado é lido uma vez, ao abrir
  const [lembradoAoAbrir] = useState(mesLembrado);
  const mes = busca.mes ?? lembradoAoAbrir ?? mesAtual();
  const comum = ehMilitarComum(eu) && !eu.soConsulta;
  // abaixo de 1024 px (celular e tablet, com o menu ao lado) as colunas não cabem: barras deitadas e o detalhe numa folha
  const deitado = !useEhTelaLarga(1024);

  const [preferencias, setPreferencias] = useState(() => lerPreferencias(eu.usuario.id));
  const mudar = (muda: (p: PreferenciasDoPainel) => PreferenciasDoPainel) => {
    const novo = muda(preferencias);
    guardarPreferencias(eu.usuario.id, novo);
    setPreferencias(novo);
    // o deslize é só da troca de mês: o que for desenhado de novo depois (outro modo) apenas cresce
    setDesliza(null);
  };
  const [dia, setDia] = useState<number | null>(null);
  const [desliza, setDesliza] = useState<'esq' | 'dir' | null>(null);
  const [aceso, setAceso] = useState<string | null>(null);

  // "Unidades subordinadas": a mesma escolha da Grade, lembrada por unidade
  const [escolhaDeBaixo, setEscolhaDeBaixo] = useState(() => ({ unidade: eu.unidade.id, valor: lerUnidadesDeBaixo(eu.unidade.id) }));
  const deBaixo = escolhaDeBaixo.unidade === eu.unidade.id ? escolhaDeBaixo.valor : lerUnidadesDeBaixo(eu.unidade.id);
  const arvore = useQuery({ ...consultaUnidadesDaBusca, enabled: !comum });
  const temUnidadesAbaixo = Array.isArray(arvore.data) && arvore.data.some((u) => u.maeId === eu.unidade.id);
  const abaixo = deBaixo.ligado;
  const alternarDeBaixo = () => {
    const valor = { ...deBaixo, ligado: !deBaixo.ligado };
    guardarUnidadesDeBaixo(eu.unidade.id, valor);
    setEscolhaDeBaixo({ unidade: eu.unidade.id, valor });
  };

  const dados = useQuery({
    ...consultaPainelDoMes(eu.unidade.id, mes, { abaixo, estados: ESTADOS_DO_PAINEL.filter((e) => preferencias.estados[e]) }),
    enabled: !comum,
    // mudar o filtro não apaga o gráfico enquanto o novo chega (as fatias deslizam); trocar de mês ou de unidade, sim
    placeholderData: (antes, pedido) => (pedido?.queryKey[2] === eu.unidade.id && pedido.queryKey[3] === mes ? antes : undefined),
  });

  const trocarMes = (m: string) => {
    lembrarMes(m);
    setDia(null);
    setDesliza(m > mes ? 'esq' : 'dir');
    void navigate({ search: { mes: m } });
  };
  useEffect(() => {
    if (dia === null) return;
    const fechar = (e: KeyboardEvent) => e.key === 'Escape' && setDia(null);
    document.addEventListener('keydown', fechar);
    return () => document.removeEventListener('keydown', fechar);
  }, [dia]);

  const p = dados.data;
  const { modo, medida } = preferencias;
  const emCotas = modo === 'cotas' && medida === 'cotas';
  // nos modos Guarnições e Funções, quem não usa guarnição fica de fora, e a legenda diz quem
  const deFora = (modo === 'guarnicoes' || modo === 'funcoes') && p ? p.servicos.filter((s) => s.expediente || s.semEscala).map((s) => s.nome) : [];
  const aviso = deFora.length ? `${listaComE(deFora)} ${deFora.length > 1 ? 'não usam guarnição e ficam' : 'não usa guarnição e fica'} de fora.` : null;
  // o seletor de guarnição só vale no modo Funções; uma guarnição guardada que não existe neste mês vale como "Todas"
  const guarnicaoId = p && modo === 'funcoes' ? guarnicaoDoSeletor(p, preferencias.guarnicaoDasFuncoes) : null;
  const itens = p ? itensDoModo(p, modo, guarnicaoId) : [];
  const ligados = chavesLigadas(itens, preferencias.ligados[modo]);
  const colunas = p ? colunasDoModo(p, modo, ligados, medida, guarnicaoId) : [];
  const referencia = p ? referenciaDoMes(p, modo, ligados, medida, colunas) : 0;
  const nenhumLigado = itens.length > 0 && ligados.size === 0;
  const temOQueDesenhar = ligados.size > 0 && totalDoMes(colunas) > 0;
  const aberta = temOQueDesenhar && dia !== null ? (colunas[dia - 1] ?? null) : null;
  const marcar = (d: number) => setDia((atual) => (atual === d ? null : d));
  const alternarItem = (item: ItemDoPainel) =>
    mudar((x) => ({ ...x, ligados: { ...x.ligados, [modo]: { ...x.ligados[modo], [item.chave]: !ligados.has(item.chave) } } }));

  const desenho = { modo, colunas, referencia, emCotas, dia, aoEscolher: marcar, aceso, desliza };
  const detalhe = aberta && { modo, mes, coluna: aberta, referencia, emCotas, abaixo, ultimo: colunas.length, aoIr: setDia, aoFechar: () => setDia(null) };

  return (
    <Moldura
      titulo="Painel do mês"
      contexto={
        <>
          <Label htmlFor="pm-mes" className="sr-only">Mês</Label>
          <CampoDeMes id="pm-mes" valor={mes} aoMudar={trocarMes} />
        </>
      }
      acaoPrincipal={
        temUnidadesAbaixo ? (
          <Button type="button" variant="secundario" aria-pressed={abaixo} title="Unidades subordinadas" onClick={alternarDeBaixo} className="aria-pressed:border-tinta aria-pressed:bg-tinta aria-pressed:text-superficie aria-pressed:hover:bg-tinta">
            <Network aria-hidden />
            <span className="max-md:sr-only">Unidades subordinadas</span>
          </Button>
        ) : undefined
      }
    >
      {comum && <p className="text-apagado">O painel do mês é dos auxiliares administrativos e gestores.</p>}
      {!comum && dados.isPending && <Espera />}
      {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
      {p && (
        <div className="pm">
          <Frase frase={fraseDoMes({ p, modo, ligados, medida, colunas, guarnicaoId })} marcado={dia} aoEscolher={marcar} />
          <div className="pm-largura">
          <div className={detalhe && !deitado ? 'pm-corpo com-dia' : 'pm-corpo'}>
            <div className="pm-cartao">
              <Filtros
                modo={modo}
                medida={medida}
                aoMudarModo={(m) => mudar((x) => ({ ...x, modo: m }))}
                aoMudarMedida={(m) => mudar((x) => ({ ...x, medida: m }))}
                guarnicoes={p.guarnicoes}
                guarnicaoId={guarnicaoId}
                aoEscolherGuarnicao={(id) => mudar((x) => ({ ...x, guarnicaoDasFuncoes: id ? (p.guarnicoes.find((g) => g.id === id)?.nome.trim().toLowerCase() ?? null) : null }))}
                aviso={aviso}
                itens={itens}
                ligados={ligados}
                totais={totaisPorItem(colunas)}
                estadosVisiveis={p.estadosVisiveis}
                estados={preferencias.estados}
                aoAlternarEstado={(e) => mudar((x) => ({ ...x, estados: { ...x.estados, [e]: !x.estados[e] } }))}
                aoAlternarItem={alternarItem}
                aoAcender={setAceso}
              />
              {temOQueDesenhar ? (
                // trocar de modo ou de mês desenha de novo: as barras crescem do chão
                deitado ? <Lista key={`${mes}|${modo}`} {...desenho} /> : <Grafico key={`${mes}|${modo}`} {...desenho} />
              ) : (
                <div className="pm-vazio">
                  <b>{nenhumLigado ? 'Ligue um item na legenda' : 'Nada lançado neste mês'}</b>
                  <span>{nenhumLigado ? 'Os itens ficam na linha acima do gráfico.' : `No que está ligado, nada em ${nomeDoMes(mes)}.`}</span>
                </div>
              )}
            </div>
            {detalhe && !deitado && <DetalheDoDia {...detalhe} />}
          </div>
          </div>
          {deitado && (
            // sem portal: a folha fica dentro de `.pm`, que a regra de menos movimento cobre
            <Dialog.Root open={!!detalhe} onOpenChange={(aberto) => !aberto && setDia(null)}>
              <Dialog.Overlay className="pm-veu" />
              <Dialog.Content className="pm-folha" data-folha-de-baixo aria-describedby={undefined}>
                <Dialog.Title className="sr-only">Detalhe do dia</Dialog.Title>
                {detalhe && <DetalheDoDia folha {...detalhe} />}
              </Dialog.Content>
            </Dialog.Root>
          )}
        </div>
      )}
    </Moldura>
  );
}
