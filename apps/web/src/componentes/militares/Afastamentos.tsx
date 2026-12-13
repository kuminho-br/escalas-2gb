import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { EdicaoAfastamento, FichaMilitar, ServicoQueSai, ServicosDoAfastamento } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaCatalogo } from '@/api/configuracoes';
import { usePendencia, useTrava } from '@/componentes/AlteracoesPendentes';
import { atualizarDepoisDaRemocao } from '@/api/escala-do-mes';
import { apagarAfastamento, atualizarMilitares, consultaServicosDoAfastamento, criarAfastamento, editarAfastamento } from '@/api/militares';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { diasNovos, servicosDaEscolha } from '@/lib/afastamentos';
import { hoje } from '@/lib/meses';
import { useAtrasado } from '@/lib/useAtrasado';
import { CadeadoDaSecao } from '@/componentes/ficha-do-militar/CadeadoDaSecao';
import { avisoDaLista, DonoDoBloco, dataBr, Secao } from './Secao';
import { ServicosQueSaem } from './ServicosQueSaem';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { useAviso } from '@/componentes/resposta/useAviso';

type Afastamento = FichaMilitar['afastamentos'][number];

/** O que a alteração manda: só o que mudou (o motivo e o boletim apagados vão como `null`). */
function oQueMudou(a: Afastamento, d: { tipo: string; inicio: string; fim: string; motivo: string; boletim: string }): EdicaoAfastamento {
  const texto = (v: string) => v.trim() || null;
  return {
    ...(d.tipo !== a.tipoAfastamentoId ? { tipoAfastamentoId: d.tipo } : {}),
    ...(d.inicio !== a.inicio ? { inicio: d.inicio } : {}),
    ...(d.fim !== a.fim ? { fim: d.fim } : {}),
    ...(texto(d.motivo) !== (a.motivo ?? null) ? { motivo: texto(d.motivo) } : {}),
    ...(texto(d.boletim) !== (a.boletim ?? null) ? { boletim: texto(d.boletim) } : {}),
  };
}

export function Afastamentos({ ficha }: { ficha: FichaMilitar }) {
  const queryClient = useQueryClient();
  const confirmar = useConfirmar();
  const avisar = useAviso();
  // afastamento é do Pecúlio: sem papel acima da lotação, a lista é só leitura
  const peculio = ficha.podeEditar.peculio;
  const tipos = useQuery(consultaCatalogo('tipos-afastamento'));
  const ativos = tipos.data?.filter((t) => t.ativo) ?? [];
  // o aviso é para quando não há lista nenhuma: uma nova busca que falha deixa a lista que já estava na tela
  const avisoDosTipos = avisoDaLista(tipos);
  const tiposNaoCarregaram = tipos.isError && !tipos.data;
  const [tipo, setTipo] = useState('');
  const [aberto, setAberto] = useState(false);
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [motivo, setMotivo] = useState('');
  const [boletim, setBoletim] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  // 6.107: o afastamento que se está alterando (nulo: um novo)
  const [alterando, setAlterando] = useState<Afastamento | null>(null);
  const tipoEscolhido = tipo || alterando?.tipoAfastamentoId || ativos[0]?.id || '';
  // o tipo desativado continua na lista do afastamento que já o usa
  const opcoes = alterando && !ativos.some((t) => t.id === alterando.tipoAfastamentoId) ? [{ id: alterando.tipoAfastamentoId, nome: alterando.tipo }, ...ativos] : ativos;
  const mudancas = alterando ? oQueMudou(alterando, { tipo: tipoEscolhido, inicio, fim, motivo, boletim }) : null;
  // o formulário aberto com uma data digitada (ou o alterado com uma mudança) é alteração pendente: trocar de ficha pergunta antes
  usePendencia('afastamento', aberto && (mudancas ? Object.keys(mudancas).length > 0 : Boolean(inicio || fim || motivo || boletim)));

  // 6.107: com o período completo, a janela pergunta o que sai antes de gravar (ao alterar, só pelos dias que o período ganha); o atraso é o de quem digita a data
  const completo = Boolean(inicio && fim && fim >= inicio);
  const periodos = !aberto || !completo ? [] : alterando ? diasNovos(alterando, { inicio, fim }) : [{ inicio, fim }];
  const chave = periodos.map((p) => `${p.inicio}..${p.fim}`).join('|');
  const chaveParada = useAtrasado(chave, 400);
  const parados = chaveParada ? chaveParada.split('|').map((x) => ({ inicio: x.slice(0, 10), fim: x.slice(12) })) : [];
  const conferencia = useQuery({ ...consultaServicosDoAfastamento(ficha.id, parados), enabled: parados.length > 0 });
  const conferindo = periodos.length > 0 && (chave !== chaveParada || conferencia.isFetching || conferencia.isPending);
  const falhou = periodos.length > 0 && !conferindo && conferencia.isError;
  // 6.175: só os serviços de que se escolhe manter ou remover (o Expediente sem escala sai sempre, RN-19, e não entra na lista nem na escolha)
  const saem: ServicoQueSai[] = servicosDaEscolha(periodos.length > 0 && !conferindo && !falhou ? (conferencia.data ?? []) : []);
  // o que já começou fica: os dias passados e, se o período pega hoje, o turno de hoje que já começou
  const passou = periodos.some((p) => p.inicio <= hoje());

  function abrirNovo() {
    fechar();
    setAberto(true);
  }
  function alterar(a: Afastamento) {
    fechar();
    setAlterando(a);
    setInicio(a.inicio);
    setFim(a.fim);
    setMotivo(a.motivo ?? '');
    setBoletim(a.boletim ?? '');
    setAberto(true);
  }

  function fechar() {
    setAberto(false);
    setAlterando(null);
    setTipo('');
    setInicio('');
    setFim('');
    setMotivo('');
    setBoletim('');
    setErro(null);
  }

  const { salvando, travar } = useTrava();
  const incluir = travar(gravar);
  // enquanto confere, ou se a conferência falhou, não se sabe se há serviços: nada grava (os dois botões de "manter" e "remover" nem aparecem, e o único fica desligado)
  const bloqueado = !tipoEscolhido || salvando || conferindo || falhou;
  // com serviços no período não há botão de enviar, e o Enter (o `onSubmit` do formulário) não escolhe por quem lança: manter ou remover é decisão dele
  /**
   * 6.175: `servicos` é a escolha de quem lança quando há serviços no período ("manter" ou "remover"); a tela só a manda nesse caso. Sem serviços o corpo é o de sempre.
   */
  async function gravar(servicos?: ServicosDoAfastamento) {
    setErro(null);
    if (mudancas && !Object.keys(mudancas).length) return fechar();
    const quantos = saem.length;
    const escolha = quantos > 0 && servicos ? { servicos } : {};
    try {
      const r = alterando
        ? await editarAfastamento(alterando.id, { ...mudancas!, ...escolha })
        // o motivo e o boletim só vão quando preenchidos
        : await criarAfastamento(ficha.id, { tipoAfastamentoId: tipoEscolhido, inicio, fim, ...(motivo.trim() ? { motivo: motivo.trim() } : {}), ...(boletim.trim() ? { boletim: boletim.trim() } : {}), ...escolha });
      atualizarMilitares(queryClient, ficha.id);
      const manteve = escolha.servicos === 'manter';
      const n = manteve ? quantos : r.removidos.length;
      // com serviços mantidos a escala não muda, mas o selo do afastamento aparece nas placas: as telas buscam de novo
      if (n) atualizarDepoisDaRemocao(queryClient);
      const quanto = n === 1 ? `1 serviço ${manteve ? 'mantido' : 'removido'}` : `${n} serviços ${manteve ? 'mantidos' : 'removidos'}`;
      avisar({ texto: `${alterando ? 'Afastamento alterado.' : 'Afastamento lançado.'}${n ? ` ${quanto}.` : ''}` });
      fechar();
    } catch (err) {
      setErro(mensagemDe(err));
    }
  }

  async function apagar(a: Afastamento) {
    if (!(await confirmar({ titulo: 'Remover o afastamento?', texto: `${a.tipo}, de ${dataBr(a.inicio)} a ${dataBr(a.fim)}.`, verbo: 'Remover', perigoso: true }))) return;
    try {
      await apagarAfastamento(a.id);
      atualizarMilitares(queryClient, ficha.id);
      avisar({ texto: 'Afastamento removido.' });
    } catch (err) {
      avisar({ texto: mensagemDe(err), erro: true });
    }
  }

  return (
    <Secao titulo="Afastamentos" acoes={!peculio ? <CadeadoDaSecao quem="o Pecúlio" /> : undefined}>
      {!peculio && <DonoDoBloco />}
      <ul className="mb-4 grid gap-1.5">
        {ficha.afastamentos.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
            <span className="font-medium">{a.tipo}</span>
            <span className="text-apagado">de {dataBr(a.inicio)} a {dataBr(a.fim)}</span>
            {peculio && (
              <span className="ml-auto flex gap-1">
                <Button size="xs" variant="discreto" aria-label={`Alterar o afastamento ${a.tipo} de ${dataBr(a.inicio)} a ${dataBr(a.fim)}`} onClick={() => alterar(a)}>Alterar</Button>
                <Button size="xs" variant="discreto" onClick={() => void apagar(a)}>Remover</Button>
              </span>
            )}
            {a.motivo && <span className="basis-full text-xs text-apagado">{`Motivo: ${a.motivo}`}</span>}
            {a.boletim && <span className="basis-full text-xs text-apagado">{`Boletim: ${a.boletim}`}</span>}
          </li>
        ))}
        {ficha.afastamentos.length === 0 && <li className="text-sm text-apagado">Nenhum afastamento.</li>}
      </ul>
      {erro && <p role="alert" className="mb-3 text-sm text-alerta">{erro}</p>}
      {peculio && !aberto && (
        <div>
          <Button type="button" variant="secundario" onClick={abrirNovo}>Incluir afastamento</Button>
        </div>
      )}
      {peculio && aberto && (
        <form onSubmit={(e) => { e.preventDefault(); if (!saem.length && !bloqueado) void incluir(); }} className="grid gap-3 border-t border-linha pt-3">
          <div className="grid gap-1.5 sm:max-w-xs">
            <Label htmlFor="af-tipo">Tipo de afastamento</Label>
            <Selecao id="af-tipo" value={tipoEscolhido} onChange={(e) => setTipo(e.target.value)} aria-invalid={tiposNaoCarregaram || undefined} aria-describedby={tiposNaoCarregaram ? 'af-tipo-erro' : undefined}>
              {opcoes.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
            </Selecao>
            {avisoDosTipos && <p id="af-tipo-erro" className="text-apoio text-alerta">{avisoDosTipos}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <div className="grid gap-1.5">
              <Label htmlFor="af-inicio">Início</Label>
              <Input id="af-inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="af-fim">Fim</Label>
              <Input id="af-fim" type="date" value={fim} onChange={(e) => setFim(e.target.value)} required />
            </div>
          </div>
          <div className="grid gap-1.5 sm:max-w-md">
            <Label htmlFor="af-motivo">Motivo</Label>
            <Input id="af-motivo" maxLength={200} placeholder="Opcional" value={motivo} aria-describedby="af-motivo-aviso" onChange={(e) => setMotivo(e.target.value)} />
            <p id="af-motivo-aviso" className="text-xs text-apagado">Não escreva diagnóstico.</p>
          </div>
          <div className="grid gap-1.5 sm:max-w-xs">
            <Label htmlFor="af-boletim">Boletim do afastamento</Label>
            <Input id="af-boletim" maxLength={60} value={boletim} placeholder="Opcional" onChange={(e) => setBoletim(e.target.value)} />
          </div>
          <ServicosQueSaem conferindo={conferindo} falhou={falhou} servicos={saem} passou={passou} aoTentar={() => void conferencia.refetch()} />
          <div className="flex flex-wrap gap-2">
            {saem.length > 0 ? (
              <>
                <Button type="button" disabled={bloqueado} onClick={() => void incluir('manter')}>{alterando ? 'Salvar e manter serviços' : 'Lançar e manter serviços'}</Button>
                <Button type="button" variant="secundario" disabled={bloqueado} onClick={() => void incluir('remover')}>{alterando ? 'Salvar e remover serviços' : 'Lançar e remover serviços'}</Button>
              </>
            ) : (
              <Button type="submit" disabled={bloqueado}>{alterando ? 'Salvar' : 'Lançar'}</Button>
            )}
            <Button type="button" variant="discreto" onClick={fechar}>Cancelar</Button>
          </div>
        </form>
      )}
    </Secao>
  );
}
