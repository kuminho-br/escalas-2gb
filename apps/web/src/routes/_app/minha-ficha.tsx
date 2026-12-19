import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, useBlocker } from '@tanstack/react-router';
import { NOME_DA_SECAO, type CampoDoPedido, type SecaoDoPedido } from 'contratos';
import { Download } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { mensagemDe } from '@/api/cliente';
import { consultaMinhaFicha } from '@/api/minha-ficha';
import { consultaMeuPedido, darCiente } from '@/api/pedidos-da-ficha';
import { haAlteracoesPendentes, registrarPendencia } from '@/componentes/AlteracoesPendentes';
import { Moldura } from '@/componentes/Moldura';
import { BotaoEditar, CartaoDaSecao, MarcaEditando, SoConsulta } from '@/componentes/minha-ficha/CartaoDaSecao';
import { CabecalhoDoMilitar, SecaoDaSenha, SituacaoFuncional } from '@/componentes/minha-ficha/ConsultaDaFicha';
import { DadoDaFicha } from '@/componentes/minha-ficha/DadoDaFicha';
import { FolhaDaFicha } from '@/componentes/minha-ficha/FolhaDaFicha';
import { EditorDeContato, EditorDeDadosPessoais, EditorDeHabilitacoes, EditorDeIdentificacao, EditorDoVoluntariado, type Pendentes, type PropsDoEditor } from '@/componentes/minha-ficha/Editores';
import { PedidoDaMinhaFicha } from '@/componentes/minha-ficha/PedidoDaMinhaFicha';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { useAviso } from '@/componentes/resposta/useAviso';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { campoDoPedido, campoEspera } from '@/lib/pedido-da-ficha';
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/_app/minha-ficha')({
  component: MinhaFichaTela,
});

const CHAVE_DA_PENDENCIA = 'minha-ficha';

/** As cinco seções que o militar pode pedir, com os campos de cada uma (na ordem da tela) e o formulário que abre no "Editar". */
const SECOES: { secao: SecaoDoPedido; campos: { campo: string; largo?: boolean }[]; Editor: (p: PropsDoEditor) => ReactNode }[] = [
  { secao: 'identificacao', campos: [{ campo: 'nomeCompleto' }, { campo: 'nomeGuerra' }, { campo: 'sexo' }], Editor: EditorDeIdentificacao },
  { secao: 'contato', campos: [{ campo: 'telefone' }, { campo: 'email' }, { campo: 'emailPessoal' }], Editor: EditorDeContato },
  { secao: 'dados_pessoais', campos: [{ campo: 'nascimento' }, { campo: 'cpf' }, { campo: 'rgFuncional' }, { campo: 'endereco', largo: true }], Editor: EditorDeDadosPessoais },
  { secao: 'habilitacoes', campos: [{ campo: 'motorista' }, { campo: 'cnh' }], Editor: EditorDeHabilitacoes },
  // 6.272: o voluntário PJES, só sim ou não; a SP aprova e preenche o processo
  { secao: 'voluntariado', campos: [{ campo: 'voluntarioPjes' }], Editor: EditorDoVoluntariado },
];

/** Uma das duas colunas: o rótulo (13 px, peso 600) e as seções. */
function Coluna({ titulo, className, children }: { titulo: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={cn('grid min-w-0 content-start gap-3.5', className)}>
      <p id={id} className="text-apoio font-semibold text-apagado">{titulo}</p>
      {children}
    </div>
  );
}

/**
 * A Minha ficha (6.127, mockup aprovado com a DESIGN): a ficha abre só para consulta, em duas colunas: à esquerda "O que você pode pedir" (Identificação, Contato, Dados pessoais, Habilitações e Voluntariado, cada uma com o seu "Editar") e
 * à direita "Só consulta" (a Situação funcional, com tudo o que vem do Pecúlio, e a Senha). "Editar" libera uma seção por vez, com "Pedir atualização" e "Cancelar"; o pedido novo soma ao que já espera. O valor pedido fica no lugar do
 * registrado, com um selo do estado (aguardando, em análise por quem, aprovado, recusado); o "Ciente" de cada campo decidido tira a marca. A seção que a unidade não libera fica só para leitura. No celular, uma coluna só,
 * com a Situação funcional primeiro.
 */
function MinhaFichaTela() {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const { data: f, error, isPending } = useQuery(consultaMinhaFicha);
  const pedido = useQuery(consultaMeuPedido).data;
  const [editando, setEditando] = useState<SecaoDoPedido | null>(null);
  // há o que perder na seção aberta? Entra nas pendências do sistema (o "Sair" do topo pergunta e a sessão que termina as limpa); a pergunta de sair da página é daqui, na página
  const aoMudar = useCallback((v: boolean) => registrarPendencia(CHAVE_DA_PENDENCIA, v), []);
  useEffect(() => () => registrarPendencia(CHAVE_DA_PENDENCIA, false), []);
  // sair da página com o que foi digitado e não enviado: a pergunta aparece na própria página (e o navegador avisa ao fechar a aba)
  const bloquear = useCallback(
    async () => (haAlteracoesPendentes(CHAVE_DA_PENDENCIA) ? !(await confirmar({ titulo: 'Sair sem pedir a atualização?', texto: 'O que você mudou nesta seção não foi enviado.', verbo: 'Sair mesmo assim' })) : false),
    [confirmar],
  );
  useBlocker({ shouldBlockFn: bloquear, enableBeforeUnload: () => haAlteracoesPendentes(CHAVE_DA_PENDENCIA) });
  // ao abrir uma seção, o foco vai ao primeiro campo; ao fechar, volta ao "Editar" dela
  const voltarA = useRef<SecaoDoPedido | null>(null);
  useEffect(() => {
    if (editando) document.querySelector<HTMLElement>('[data-secao-editando] input, [data-secao-editando] select')?.focus();
    else if (voltarA.current) {
      document.querySelector<HTMLElement>(`[data-editar="${voltarA.current}"]`)?.focus();
      voltarA.current = null;
    }
  }, [editando]);
  // "Exportar PDF": a folha da ficha é a vista de impressão (window.print); o dia e a hora da emissão são os de quando a pessoa imprime (também com Ctrl+P)
  const [emitidaEm, setEmitidaEm] = useState(() => new Date());
  useEffect(() => {
    const antes = () => flushSync(() => setEmitidaEm(new Date()));
    window.addEventListener('beforeprint', antes);
    return () => window.removeEventListener('beforeprint', antes);
  }, []);
  const exportar = () => {
    flushSync(() => setEmitidaEm(new Date()));
    window.print();
  };
  if (isPending) return <Espera />;
  if (error) return <p role="alert" className="text-alerta">{mensagemDe(error)}</p>;

  const liberada = (s: SecaoDoPedido) => Boolean(pedido?.secoesEditaveis.includes(s));
  // o que já espera a decisão (aguardando ou em análise): o formulário traz o valor pedido, e a nota diz que o novo soma
  const esperando = (pedido?.aguardando?.campos ?? []).filter(campoEspera);
  const pendentes: Pendentes = Object.fromEntries(esperando.map((c) => [c.campo, c.pedido]));
  const esperam = Object.fromEntries(esperando.map((c) => [c.campo, c.emAnalise ? 'analise' : 'aguarda'])) as PropsDoEditor['esperam'];
  const fechar = (s: SecaoDoPedido) => {
    registrarPendencia(CHAVE_DA_PENDENCIA, false);
    voltarA.current = s;
    setEditando(null);
  };
  // o "Ciente" de um campo decidido: guarda, relê o pedido e leva o foco ao próximo "Ciente" (ou ao título)
  const aoCiente = async (c: CampoDoPedido) => {
    try {
      await darCiente(c.id);
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
      throw e;
    }
    await queryClient.invalidateQueries({ queryKey: consultaMeuPedido.queryKey });
    setTimeout(() => {
      const proximo = document.querySelector<HTMLElement>('[aria-label^="Ciente:"]');
      const titulo = document.querySelector<HTMLElement>('h1');
      if (proximo) proximo.focus();
      else if (titulo) {
        titulo.tabIndex = -1;
        titulo.focus();
      }
    }, 0);
  };
  // o atalho do aviso do pedido: rola até o campo e acende o lugar dele
  const aoIr = (c: CampoDoPedido) => {
    const el = document.querySelector<HTMLElement>(`[data-campo-da-ficha="${c.campo}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: pedeMenosMovimento() ? 'auto' : 'smooth' });
    el.classList.remove('brilho-do-campo');
    void el.offsetWidth;
    el.classList.add('brilho-do-campo');
  };

  return (
    <div className="mx-auto w-full max-w-288">
    <Moldura
      titulo="Minha ficha"
      acaoPrincipal={
        <Button type="button" variant="secundario" className="print:hidden" onClick={exportar}>
          <Download aria-hidden />
          Exportar PDF
        </Button>
      }
    >
      <div className="@container grid gap-3.5 text-corpo">
        <CabecalhoDoMilitar ficha={f} />
        {pedido && <PedidoDaMinhaFicha pedido={pedido} aoIr={aoIr} />}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5 @min-[900px]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] @min-[900px]:items-start">
          <Coluna titulo="O que você pode pedir">
            {SECOES.map(({ secao, campos, Editor }) => {
              const titulo = NOME_DA_SECAO[secao];
              const aberta = editando === secao;
              const lateral = !liberada(secao) ? (
                <SoConsulta />
              ) : aberta ? (
                <MarcaEditando />
              ) : (
                <BotaoEditar secao={secao} bloqueado={editando !== null} aoClicar={() => setEditando(secao)} />
              );
              return (
                <CartaoDaSecao key={secao} titulo={titulo} lateral={lateral} consulta={!liberada(secao)} editando={aberta}>
                  {aberta ? (
                    <Editor ficha={f} pendentes={pendentes} esperam={esperam} abertos={esperando.length} aoFechar={() => fechar(secao)} aoMudar={aoMudar} />
                  ) : (
                    <>
                      <dl className="my-3.75 grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-x-6 gap-y-3.5">
                        {campos.map(({ campo, largo }) => (
                          <DadoDaFicha
                            key={campo}
                            campo={campo}
                            ficha={f}
                            largo={largo}
                            aoCiente={aoCiente}
                            doPedido={campoDoPedido(pedido, campo)}
                          />
                        ))}
                      </dl>
                      {!liberada(secao) && <p className="text-apoio text-apagado">A sua unidade não liberou pedidos nesta parte. Para mudar algo aqui, fale com quem cuida do Pecúlio.</p>}
                    </>
                  )}
                </CartaoDaSecao>
              );
            })}
          </Coluna>
          <Coluna titulo="Só consulta" className="@max-[899px]:order-first @min-[900px]:sticky @min-[900px]:top-3">
            <SituacaoFuncional ficha={f} />
            <SecaoDaSenha />
          </Coluna>
        </div>
      </div>
      <FolhaDaFicha ficha={f} emitidaEm={emitidaEm} />
    </Moldura>
    </div>
  );
}
