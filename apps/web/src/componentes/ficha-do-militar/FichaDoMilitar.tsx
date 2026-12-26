import { useQuery } from '@tanstack/react-query';
import { Link, type LinkProps } from '@tanstack/react-router';
import { artigoDaSigla, type CampoDoPedido, type FichaMilitar, type SecaoDoPedido } from 'contratos';
import { ChevronLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ehAdministrador, type Eu } from '@/api/eu';
import { consultaPedidoDaFicha } from '@/api/pedidos-da-ficha';
import { ProvedorDePendencias } from '@/componentes/AlteracoesPendentes';
import { AcessoAoSistema } from '@/componentes/militares/AcessoAoSistema';
import { Afastamentos } from '@/componentes/militares/Afastamentos';
import { ApagarMilitar } from '@/componentes/militares/ApagarMilitar';
import { AvisoDeCadastro } from '@/componentes/militares/AvisoDeCadastro';
import { Comportamento } from '@/componentes/militares/Comportamento';
import { Contato } from '@/componentes/militares/Contato';
import { DadosPessoais } from '@/componentes/militares/DadosPessoais';
import { Identificacao } from '@/componentes/militares/Identificacao';
import { Motorista } from '@/componentes/militares/Motorista';
import { NotasDoMilitar } from '@/componentes/militares/NotasDoMilitar';
import { Rastreio } from '@/componentes/militares/Rastreio';
import { Voluntariado } from '@/componentes/militares/Voluntariado';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { periodoAtual } from '@/lib/linha-do-tempo-militar';
import { hoje } from '@/lib/meses';
import { NOME_JORNADA } from '@/lib/militares';
import { pedeMenosMovimento } from '@/lib/transicao-login/regra';
import { AvisoDoPedido } from './AvisoDoPedido';
import { type SecaoDeCampos } from './campos';
import { DentroDaFichaNova } from './contexto';
import { SecaoDaFicha, type PedidoDaSecao } from './SecaoDaFicha';
import { SumarioDaFicha } from './SumarioDaFicha';

/** O módulo em que a ficha foi aberta: ela não troca de módulo (decisão do usuário, 06/12/2026). */
export type ModuloDaFicha = 'peculio' | 'escalas';

const SEM_BM = (postoGrad: string) => postoGrad.replace(/\s*BM$/i, '');

/** Quem é o militar, numa olhada: posto, nome de guerra, nome completo, matrícula, lotação, jornada e equipe, situação e (no Pecúlio) comportamento. */
function QuemEOMilitar({ ficha: f, modulo }: { ficha: FichaMilitar; modulo: ModuloDaFicha }) {
  const atual = periodoAtual(f.rastreio, hoje());
  const jornada = atual ? `${NOME_JORNADA[atual.jornada]}${atual.equipe ? `, equipe ${atual.equipe}` : ''}` : null;
  const fatos: (ReactNode | null)[] = [
    <>Matrícula <b className="font-semibold text-tinta">{f.matricula}</b></>,
    atual?.lotacao ?? null,
    jornada,
    f.situacaoDoMilitar?.nome ?? null,
    modulo === 'peculio' && f.comportamento ? `Comportamento ${f.comportamento.toLowerCase()}` : null,
  ];
  return (
    <header aria-label="Resumo do militar" className="grid gap-0.5 rounded-superficie border border-linha bg-superficie px-4.5 py-4 shadow-[inset_4px_0_0_var(--color-vinho-texto)]">
      <p className="font-cond text-titulo font-semibold tracking-[0.01em]">
        <span className="font-sans text-nome font-medium tracking-normal text-apagado">{f.posto}</span> <span>{f.nomeGuerra}</span>
      </p>
      {f.nomeCompleto && <p className="text-apagado">{f.nomeCompleto}</p>}
      <ul className="mt-2.5 flex flex-wrap gap-1.5">
        {fatos.filter((x) => x !== null).map((x, i) => (
          <li key={i}>
            <Etiqueta tipo="neutra" className="gap-1">{x}</Etiqueta>
          </li>
        ))}
      </ul>
    </header>
  );
}

/**
 * A ficha do militar no Pecúlio e nas Escalas (6.130, mockup aprovado: 1B, sumário). Abre para leitura, no estilo da Minha ficha: o sumário à esquerda (fixo em tela larga), as seções em cartões, cada uma com o seu "Editar" (grava na
 * hora, sem virar pedido) ou, sem poder, o cadeado "Quem muda: …"; o pedido do militar aparece no próprio campo. A ficha não troca de módulo: o alto diz onde a pessoa está ("Pecúlio" ou "Escalas") e leva de volta à lista de onde veio.
 * No Pecúlio ela traz também Dados pessoais e Comportamento; nas Escalas, só o que serve à escala.
 */
export function FichaDoMilitar({ ficha, eu, modulo, voltarPara, voltarBusca, voltarRotulo }: { ficha: FichaMilitar; eu: Eu; modulo: ModuloDaFicha; voltarPara: LinkProps['to']; voltarBusca?: LinkProps['search']; voltarRotulo?: string }) {
  const peculio = modulo === 'peculio';
  const [editando, setEditando] = useState<SecaoDeCampos | null>(null);
  const pedidoDaFicha = useQuery(consultaPedidoDaFicha(ficha.id)).data;
  const souEu = (por: string) => por === `${SEM_BM(eu.militar.postoGrad)} ${eu.militar.nomeGuerra}`;

  // o pedido que a ficha mostra: os campos que esperam; nas Escalas, só os das Habilitações (o resto é do Pecúlio)
  const doModulo = (s: SecaoDoPedido) => peculio || s === 'habilitacoes';
  const esperando = (pedidoDaFicha?.pedido?.campos ?? []).filter((c) => c.situacao === 'pendente' && doModulo(c.secao));
  const pedidoDe = (secao: SecaoDoPedido): PedidoDaSecao => ({
    campos: new Map(esperando.filter((c) => c.secao === secao).map((c) => [c.campo, c])),
    podeDecidir: Boolean(pedidoDaFicha?.podeDecidir[secao]),
    souEu,
  });
  const algumDecide = SECOES_DO_AVISO.some((s) => doModulo(s) && pedidoDaFicha?.podeDecidir[s]);
  // o atalho do aviso: rola até o campo e acende o lugar dele
  const aoIr = (c: CampoDoPedido) => {
    const el = document.querySelector<HTMLElement>(`[data-campo-da-ficha="${c.campo}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: pedeMenosMovimento() ? 'auto' : 'smooth' });
    el.classList.remove('brilho-do-campo');
    void el.offsetWidth;
    el.classList.add('brilho-do-campo');
  };

  const peculioPode = ficha.podeEditar.peculio;
  const habilitacoesPode = ficha.podeEditar.peculio || ficha.podeEditar.escala;
  const secao = (s: SecaoDeCampos, editor: ReactNode, podeMudar: boolean, quemMuda: string, pedido?: PedidoDaSecao) => (
    <SecaoDaFicha
      key={`${s}-${ficha.id}`}
      secao={s}
      ficha={ficha}
      quemMuda={quemMuda}
      podeMudar={podeMudar}
      editando={editando === s}
      outraAberta={editando !== null && editando !== s}
      aoEditar={() => setEditando(s)}
      aoFechar={() => setEditando(null)}
      editor={editor}
      pedido={pedido}
    />
  );
  const doPeculio = (s: SecaoDeCampos, editor: ReactNode, pedido?: PedidoDaSecao) => secao(s, editor, peculioPode, 'o Pecúlio', pedido);
  const comDadosPessoais = peculio && ficha.veDadosRestritos;
  // o que o sumário lista, na ordem da tela
  const itens = [
    { id: 'identificacao', nome: 'Identificação' },
    { id: 'contato', nome: 'Contato' },
    ...(comDadosPessoais ? [{ id: 'dados_pessoais', nome: 'Dados pessoais' }] : []),
    { id: 'habilitacoes', nome: 'Habilitações' },
    { id: 'voluntariado', nome: 'Voluntariado' },
    { id: 'situacao', nome: 'Histórico funcional' },
    ...(peculio ? [{ id: 'comportamento', nome: 'Comportamento' }] : []),
    { id: 'afastamentos', nome: 'Afastamentos' },
    { id: 'acesso', nome: 'Acesso ao sistema' },
  ];
  const sigla = eu.unidade.sigla;
  const rotuloVoltar = voltarRotulo ?? (peculio ? `Pecúlio ${artigoDaSigla(sigla)} ${sigla}` : 'Militares');
  return (
    <ProvedorDePendencias>
      <DentroDaFichaNova.Provider value>
        <div data-ficha-nova data-modulo={modulo} className="@container mx-auto grid w-full max-w-288 gap-3.5 p-4 text-corpo">
          <nav aria-label="Onde você está" className="-mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex h-6 items-center rounded-controle bg-tinta px-2 text-apoio leading-none font-semibold text-superficie">{peculio ? 'Pecúlio' : 'Escalas'}</span>
            <Link to={voltarPara} search={voltarBusca} className="inline-flex min-h-8 items-center gap-1 text-apoio text-apagado hover:text-tinta hover:underline hover:underline-offset-3">
              <ChevronLeft aria-hidden className="size-4" strokeWidth={2} />
              {rotuloVoltar}
            </Link>
          </nav>
          <h2 className="font-cond text-titulo font-semibold">Ficha do militar</h2>
          <QuemEOMilitar ficha={ficha} modulo={modulo} />
          {ficha.pendencias.length > 0 && <AvisoDeCadastro ficha={ficha} />}
          {/* as notas são uma lista só nas duas fichas (decisão do usuário, 06/12): o quadro vai no alto, em faixa */}
          <NotasDoMilitar militarId={ficha.id} nomeDoMilitar={`${ficha.posto} ${ficha.nomeGuerra}`} modulo={modulo} eu={eu} />
          {pedidoDaFicha?.pedido && <AvisoDoPedido pedido={pedidoDaFicha.pedido} campos={esperando} podeDecidir={algumDecide} comFila={peculio} aoIr={aoIr} />}
          <div className="grid gap-3.5 @min-[900px]:grid-cols-[200px_minmax(0,1fr)] @min-[900px]:items-start">
            <SumarioDaFicha itens={itens} />
            <div className="grid min-w-0 content-start gap-3.5">
              {doPeculio('identificacao', <Identificacao key={`i-${ficha.id}`} ficha={ficha} />, pedidoDe('identificacao'))}
              {doPeculio('contato', <Contato key={`c-${ficha.id}`} ficha={ficha} />, pedidoDe('contato'))}
              {comDadosPessoais && doPeculio('dados_pessoais', <DadosPessoais key={`d-${ficha.id}`} ficha={ficha} />, pedidoDe('dados_pessoais'))}
              {secao('habilitacoes', <Motorista key={`m-${ficha.id}`} ficha={ficha} />, habilitacoesPode, 'as Escalas e o Pecúlio', pedidoDe('habilitacoes'))}
              <div id="pf-sec-voluntariado" className="scroll-mt-3"><Voluntariado key={`v-${ficha.id}`} ficha={ficha} pedido={pedidoDe('voluntariado')} /></div>
              <div id="pf-sec-situacao" className="scroll-mt-3"><Rastreio key={`r-${ficha.id}`} ficha={ficha} unidadeId={eu.unidade.id} /></div>
              {peculio && doPeculio('comportamento', <Comportamento key={`p-${ficha.id}`} ficha={ficha} />)}
              <div id="pf-sec-afastamentos" className="scroll-mt-3"><Afastamentos key={`a-${ficha.id}`} ficha={ficha} /></div>
              <div id="pf-sec-acesso" className="scroll-mt-3"><AcessoAoSistema key={`s-${ficha.id}`} ficha={ficha} /></div>
              {/* só o administrador do sistema apaga um militar, e no fim da ficha */}
              {ehAdministrador(eu) && <ApagarMilitar key={`x-${ficha.id}`} ficha={ficha} />}
            </div>
          </div>
        </div>
      </DentroDaFichaNova.Provider>
    </ProvedorDePendencias>
  );
}

const SECOES_DO_AVISO: SecaoDoPedido[] = ['identificacao', 'contato', 'dados_pessoais', 'habilitacoes', 'voluntariado'];
