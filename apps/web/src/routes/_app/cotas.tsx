import { useTravadoPor } from '@/api/travas';
import { AvisoDeTrava } from '@/componentes/AvisoDeTrava';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { mesPorExtenso, nomeDoMes, somarMeses, type Cota, Mes } from 'contratos';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { mensagemComCampo, mensagemDe } from '@/api/cliente';
import { atualizarCotas, consultaCotas, consultaCotasAbaixo, copiarCotas, criarCota, editarCota, removerCota } from '@/api/cotas';
import { consultaServicos } from '@/api/servicos';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { CalendarioDaCota } from '@/componentes/cotas/CalendarioDaCota';
import { ExportarCotas } from '@/componentes/cotas/ExportarCotas';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { ImportarPlanilha } from '@/componentes/ImportarPlanilha';
import { QuadradoDaCor } from '@/componentes/QuadradoDaCor';
import { corLegivel } from '@/lib/cores';
import { Selecao } from '@/componentes/Selecao';
import { useDescartarDigitado } from '@/componentes/DescartarDigitado';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { lembrarMes, mesLembrado } from '@/lib/mes-de-trabalho';
import { mesAtual } from '@/lib/meses';
import { Moldura } from '@/componentes/Moldura';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Espera } from '@/componentes/resposta/Espera';
import { Vazio } from '@/componentes/resposta/Vazio';

export const Route = createFileRoute('/_app/cotas')({
  // o "Cotas do mês" do Painel do mês abre no mês que se estava vendo (6.139)
  validateSearch: (s: Record<string, unknown>): { mes?: string } => ({ mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined }),
  component: Cotas,
});

function Cotas() {
  const { eu } = Route.useRouteContext();
  // numa unidade só de consulta as cotas se veem e não se alteram: sem importar, copiar, adicionar, editar nem remover
  // travada por uma unidade de cima (6.98.2), a tela também vira só de consulta
  const travado = useTravadoPor(eu.unidade.id, 'cotas');
  const soConsulta = eu.soConsulta || travado !== null;
  const queryClient = useQueryClient();
  // abre no último mês visto, como a Escala do mês (6.207); o mês do endereço vence
  const busca = Route.useSearch();
  const [mes, setMes] = useState(() => busca.mes ?? mesLembrado() ?? mesAtual());
  const cotas = useQuery(consultaCotas(eu.unidade.id, mes));
  // 6.202: as das unidades de baixo, só para ver; pedem o nível nesta unidade (na só de consulta, nem se pedem)
  const abaixo = useQuery({ ...consultaCotasAbaixo(eu.unidade.id, mes), enabled: !eu.soConsulta });
  const [dialogo, setDialogo] = useState<{ cota?: Cota } | null>(null);
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const anterior = somarMeses(mes, -1);

  const { salvando: copiando, travar } = useTrava();
  // travada: dois cliques seguidos mandam um pedido só, e o botão fica apagado enquanto copia
  const copiar = travar(async () => {
    try {
      const { copiados, puladas } = await copiarCotas(eu.unidade.id, anterior, mes);
      atualizarCotas(queryClient);
      const deAntes = mesPorExtenso(anterior);
      const deFora = puladas === 1 ? '1 de serviço desativado ficou de fora' : `${puladas} de serviço desativado ficaram de fora`;
      let texto: string;
      if (copiados > 0) texto = `${copiados} ${copiados === 1 ? 'cota copiada' : 'cotas copiadas'} de ${deAntes}.${puladas > 0 ? ` ${deFora}.` : ''}`;
      // só diz o que ficou de fora: o mês pode ter outras cotas que o destino já tinha, então não afirma que "todas" são de serviço desativado
      else if (puladas > 0) texto = `Nenhuma cota copiada: ${deFora}. Reative o serviço na tela de Turnos para ${puladas === 1 ? 'copiá-la' : 'copiá-las'}.`;
      else texto = `Nenhuma cota nova: ${deAntes} não tem cotas, ou elas já estão em ${mesPorExtenso(mes)}.`;
      avisar({ texto });
    } catch (err) {
      avisar({ texto: mensagemDe(err), erro: true });
    }
  });

  async function remover(c: Cota & { id: string }) {
    if (!(await confirmar({ titulo: 'Remover a cota?', texto: `Cota de ${c.servico} de ${mesPorExtenso(mes)}.`, verbo: 'Remover', perigoso: true }))) return;
    try {
      await removerCota(c.id);
      atualizarCotas(queryClient);
      avisar({ texto: `Cota de ${c.servico} removida.` });
    } catch (err) {
      avisar({ texto: mensagemDe(err), erro: true });
    }
  }

  return (
    <Moldura
      titulo="Cotas"
      ajuda="cotas"
      aviso={<AvisoDeTrava assunto="cotas" unidadeId={eu.unidade.id} />}
      acaoPrincipal={
        <div className="flex flex-wrap gap-2">
          {!soConsulta && (
            <>
              <ImportarPlanilha cadastro="cotas" rotulo="as cotas" aoConcluir={() => atualizarCotas(queryClient)} />
              <Button variant="secundario" disabled={copiando} onClick={() => void copiar()}>Copiar do mês anterior</Button>
            </>
          )}
          {/* quem só consulta também exporta (a planilha é de leitura) */}
          <ExportarCotas unidadeId={eu.unidade.id} mes={mes} cotas={cotas.data} abaixo={abaixo.data} />
          {!soConsulta && (
            <Button onClick={() => setDialogo({})}>
              <Plus aria-hidden />
              Adicionar cota
            </Button>
          )}
        </div>
      }
    >

      <div className="rounded-xl border border-linha bg-superficie">
        <div className="flex flex-wrap items-end gap-4 border-b border-linha p-4">
          <div className="grid gap-1.5">
            <Label htmlFor="cotas-mes">Mês</Label>
            <CampoDeMes id="cotas-mes" valor={mes} aoMudar={(m) => { lembrarMes(m); setMes(m); }} />
          </div>
          {/* o destino é de quem grava (adicionar e copiar); na consulta não há nada para gravar */}
          {!soConsulta && <p className="pb-2 text-sm text-apagado">Destino: {eu.unidade.sigla}</p>}
        </div>

        {cotas.isPending && <Espera className="p-4" />}
        {cotas.error && <p role="alert" className="p-4 text-alerta">{mensagemDe(cotas.error)}</p>}
        {cotas.data && cotas.data.length === 0 && (
          <div className="px-4">
            <Vazio titulo={`Nenhuma cota em ${mesPorExtenso(mes)}`} frase={soConsulta ? 'Não há cotas neste mês.' : 'Adicione uma cota ou copie as do mês anterior, pelos botões do alto.'} />
          </div>
        )}
        {cotas.data && cotas.data.length > 0 && (
          <div className="overflow-x-auto">
            <TabelaDeCotas cotas={cotas.data} comAcoes={!soConsulta} aoEditar={(c) => setDialogo({ cota: c })} aoRemover={(c) => void remover(c)} unidadeId={soConsulta ? undefined : eu.unidade.id} />
          </div>
        )}
      </div>

      {abaixo.error && <p role="alert" className="mt-4 text-alerta">{mensagemDe(abaixo.error)}</p>}
      {abaixo.data?.map((u) => (
        <section key={u.unidadeId} aria-labelledby={`cotas-de-${u.unidadeId}`} className="mt-4 rounded-xl border border-linha bg-superficie">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-linha px-4 py-3">
            <h2 id={`cotas-de-${u.unidadeId}`} className="font-cond text-bloco font-semibold">{u.sigla}</h2>
            <p className="text-sm text-apagado">{`Para alterar, entre na ${u.sigla}.`}</p>
          </div>
          <div className="overflow-x-auto">
            <TabelaDeCotas cotas={u.cotas} comAcoes={false} />
          </div>
        </section>
      ))}

      {dialogo && (
        <CotaDialogo
          key={dialogo.cota?.id ?? 'nova'}
          unidadeId={eu.unidade.id}
          mes={mes}
          cota={dialogo.cota}
          proximaPrioridade={Math.max(0, ...(cotas.data ?? []).map((c) => c.prioridade)) + 1}
          aoFechar={() => setDialogo(null)}
        />
      )}
    </Moldura>
  );
}

/** A tabela das cotas de uma unidade: a própria, com os botões de quem grava, e as das unidades de baixo, só para ver (6.202). */
function TabelaDeCotas({ cotas, comAcoes, aoEditar, aoRemover, unidadeId }: { cotas: Cota[]; comAcoes: boolean; aoEditar?: (c: Cota) => void; aoRemover?: (c: Cota & { id: string }) => void; unidadeId?: string }) {
  return (
    <table className="w-full min-w-max text-sm">
      <thead>
        <tr className="border-b border-linha text-left text-xs text-apagado">
          <th className="px-4 py-2 font-normal">Prioridade</th>
          <th className="px-4 py-2 font-normal">Serviço</th>
          <th className="px-4 py-2 font-normal">Distribuídas</th>
          <th className="px-4 py-2 font-normal">Dias</th>
          {comAcoes && <th className="px-4 py-2" />}
        </tr>
      </thead>
      <tbody>
        {cotas.map((c) => (
          <LinhaCota
            key={c.id ?? `sobra-${c.servicoId}`}
            c={c}
            comAcoes={comAcoes}
            aoEditar={!comAcoes || c.id === null || !aoEditar ? undefined : () => aoEditar(c)}
            aoRemover={!comAcoes || c.id === null || !aoRemover ? undefined : () => aoRemover(c as Cota & { id: string })}
            unidadeId={unidadeId}
          />
        ))}
      </tbody>
    </table>
  );
}

/**
 * Uma cota do mês. `comAcoes`: a tabela tem a coluna dos botões (quem grava); a linha só da sobra (sem `id`, 6.178) deixa a célula vazia, sem editar, remover nem o calendário dos dias. A barra e o
 * "34 de 46" contam pelo total disponível (a recebida mais a sobra do mês anterior), e a separação ("40 do mês + 6 de novembro") vem embaixo quando há sobra.
 */
function LinhaCota({ c, comAcoes, aoEditar, aoRemover, unidadeId }: { c: Cota; comAcoes: boolean; aoEditar?: () => void; aoRemover?: () => void; /** só quem grava (fora da consulta) tem o calendário dos dias */ unidadeId?: string }) {
  const passou = c.distribuidas > c.disponivel;
  // 6.200: a sobra que o mês seguinte já usou não resta mais aqui: conta na barra, e a linha de baixo separa
  const usadas = c.distribuidas + c.usadaPeloSeguinte;
  const nome = c.servico;
  return (
    <tr className="border-b border-linha/60 last:border-0">
      <td className="px-4 py-2.5 font-cond text-base font-semibold">{c.prioridade}</td>
      <td className="px-4 py-2.5">
        <span className="flex items-center gap-2">
          <QuadradoDaCor cor={c.cor} ajustada />
          <span className="font-medium">{c.servico}</span>
        </span>
      </td>
      <td className="px-4 py-2.5">
        <div className="grid gap-1">
          <div className="flex items-center gap-3">
            <div
              role="progressbar"
              aria-label={`Distribuídas de ${c.servico}`}
              aria-valuemin={0}
              aria-valuemax={c.disponivel}
              aria-valuenow={Math.min(usadas, c.disponivel)}
              aria-valuetext={passou ? `${c.distribuidas} de ${c.disponivel}: passou da cota` : undefined}
              className="h-2 w-40 overflow-hidden rounded-full bg-fundo"
            >
              <div
                className={passou ? 'h-full bg-alerta' : 'h-full'}
                style={{ width: `${Math.min(100, (usadas / c.disponivel) * 100)}%`, backgroundColor: passou ? undefined : corLegivel(c.cor).fundo }}
              />
            </div>
            <span className={passou ? 'font-medium text-alerta' : ''}>{usadas} de {c.disponivel}</span>
          </div>
          {c.sobra && <span className="text-apoio text-apagado">{`${c.quantidade} do mês + ${c.sobra.quantidade} de ${nomeDoMes(c.sobra.mes)}`}</span>}
          {c.usadaPeloSeguinte > 0 && (
            <span className="text-apoio text-apagado">{`${c.distribuidas} em ${nomeDoMes(c.mes)} + ${c.usadaPeloSeguinte} ${c.usadaPeloSeguinte === 1 ? 'usada' : 'usadas'} em ${nomeDoMes(somarMeses(c.mes, 1))}`}</span>
          )}
        </div>
      </td>
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span className="text-apagado">{c.dias.length === 0 ? 'Só o total' : `${c.dias.length} ${c.dias.length === 1 ? 'dia' : 'dias'} com meta`}</span>
          {unidadeId && c.id !== null && <CalendarioDaCota unidadeId={unidadeId} cota={c as Cota & { id: string }} />}
        </div>
      </td>
      {comAcoes && (
        <td className="px-4 py-2.5">
          {aoEditar && aoRemover && (
            <span className="flex justify-end gap-1">
              <Button type="button" size="icon" variant="discreto" aria-label={`Editar cota de ${nome}`} onClick={aoEditar}>
                <Pencil aria-hidden />
              </Button>
              <Button type="button" size="icon" variant="discreto" aria-label={`Remover cota de ${nome}`} onClick={aoRemover}>
                <Trash2 aria-hidden />
              </Button>
            </span>
          )}
        </td>
      )}
    </tr>
  );
}

function CotaDialogo({ unidadeId, mes, cota, proximaPrioridade, aoFechar }: { unidadeId: string; mes: string; cota?: Cota; proximaPrioridade: number; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const descarte = useDescartarDigitado(aoFechar);
  const servicos = useQuery(consultaServicos(unidadeId));
  // cota só existe para serviço PJES ou diária; o da cota que se edita entra mesmo se foi desativado
  const opcoes = (servicos.data ?? []).filter((s) => s.tipo !== 'ordinario' && (s.ativo || s.id === cota?.servicoId));
  const [servicoId, setServicoId] = useState(cota?.servicoId ?? '');
  const [quantidade, setQuantidade] = useState(cota ? String(cota.quantidade) : '');
  const [prioridade, setPrioridade] = useState(String(cota?.prioridade ?? proximaPrioridade));
  // a cota nova nasce com a opção ligada (6.178): o que faltar escalar neste mês entra no mês seguinte
  const [acumula, setAcumula] = useState(cota?.acumula ?? true);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const escolhido = servicoId || opcoes[0]?.id || '';

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvando(true);
    const dados = { servicoId: escolhido, quantidade: Number(quantidade), prioridade: Number(prioridade), acumula };
    try {
      if (cota?.id) await editarCota(cota.id, dados);
      else await criarCota(unidadeId, { mes, ...dados });
      atualizarCotas(queryClient);
      aoFechar();
    } catch (err) {
      setErro(mensagemComCampo(err));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open onOpenChange={descarte.aoMudarAberto}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{cota ? 'Editar cota' : 'Adicionar cota'}</DialogTitle>
          <DialogDescription>Cota de {mesPorExtenso(mes)}. A prioridade 1 é preenchida primeiro.</DialogDescription>
        </DialogHeader>
        <form ref={descarte.ref} onSubmit={salvar} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="ct-servico">Serviço</Label>
            <Selecao id="ct-servico" value={escolhido} onChange={(e) => setServicoId(e.target.value)}>
              {opcoes.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </Selecao>
            {servicos.data && opcoes.length === 0 && <p className="text-xs text-alerta">Cadastre um serviço PJES ou diária na tela de Turnos.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="ct-quantidade">Quantidade</Label>
              <Input id="ct-quantidade" type="number" min={1} max={10000} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ct-prioridade">Prioridade</Label>
              <Input id="ct-prioridade" type="number" min={1} max={1000} value={prioridade} onChange={(e) => setPrioridade(e.target.value)} required />
            </div>
          </div>
          <div className="grid gap-1">
            <label className="flex items-center gap-2 text-corpo">
              <Checkbox checked={acumula} aria-describedby="ct-acumula-apoio" onChange={(e) => setAcumula(e.target.checked)} />
              Acumula para o mês seguinte
            </label>
            <p id="ct-acumula-apoio" className="pl-7 text-apoio text-apagado">O que faltar escalar neste mês entra no mês seguinte.</p>
          </div>
          {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          <DialogFooter>
            <Button type="submit" disabled={salvando || !escolhido}>Salvar</Button>
          </DialogFooter>
        </form>
        {descarte.confirmacao}
      </DialogContent>
    </Dialog>
  );
}
