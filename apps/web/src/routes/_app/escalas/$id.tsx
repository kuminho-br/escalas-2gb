import { useTravadoPor } from '@/api/travas';
import { AreaTravada } from '@/componentes/AreaTravada';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { DiasDoc, Distribuicao, MilitaresDoc, type Escala } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { ehGestorOuAdministrador } from '@/api/eu';
import { atualizarEscalas, consultaEscala, editarEscala, mudarSituacaoEscala } from '@/api/escalas';
import { AcoesDoBloco, ProvedorDePendencias, usePendencia, useTrava, useSincronizar } from '@/componentes/AlteracoesPendentes';
import { Matriz } from '@/componentes/escalas/Matriz';
import { QuemAssina, type Assinante } from '@/componentes/escalas/QuemAssina';
import { FichaPainel } from '@/componentes/ListaDetalhe';
import { ServicosDaEscala } from '@/componentes/escalas/ServicosDaEscala';
import { AcoesDoItem, AvisosDaAdaptacao } from '@/componentes/Adaptacao';
import { AvisoDeHerdado } from '@/componentes/MarcaDeHerdado';
import { DesligarNaUnidade } from '@/componentes/escalas/DesligarNaUnidade';
import { Secao } from '@/componentes/militares/Secao';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Espera } from '@/componentes/resposta/Espera';

export const Route = createFileRoute('/_app/escalas/$id')({
  component: Ficha,
});

function Ficha() {
  const { id } = Route.useParams();
  const { eu } = Route.useRouteContext();
  const { data: e, error, isPending } = useQuery(consultaEscala(id, eu.unidade.id));
  const travado = useTravadoPor(eu.unidade.id, 'escalas') !== null;
  if (isPending) return <Espera className="p-4" />;
  if (error) return <p role="alert" className="p-4 text-alerta">{mensagemDe(error)}</p>;
  return (
    <ProvedorDePendencias>
      <FichaPainel titulo={e.nome} voltarPara="/escalas" etiqueta={e.ativa ? undefined : 'desativada'} resumo={`Título no documento: ${e.titulo}.`} aviso={<><AvisoDeHerdado sigla={e.herdadoDe} /><AvisosDaAdaptacao tipo="escalas" id={e.id} ficha={e} herdadoDe={e.herdadoDe} /></>} acoes={
          <div className="grid justify-items-end gap-2">
            <Link to="/escalas/$id/ordem" params={{ id: e.id }} className="text-sm font-medium text-vinho-texto underline underline-offset-2">Ordem de escalação</Link>
            {!travado && !e.herdadoDe && <Situacao key={`s-${e.id}`} e={e} />}
            {/* 6.322: a trava de cima não impede desligar: só esconde na unidade o que ela não usa */}
            <DesligarNaUnidade key={`d-${e.id}`} escala={e} unidadeId={eu.unidade.id} podeMudar={ehGestorOuAdministrador(eu)} />
            <div className="flex flex-wrap items-center justify-end gap-2"><AcoesDoItem tipo="escalas" id={e.id} nome={e.nome} ficha={e} herdadoDe={e.herdadoDe} /></div>
          </div>
        }>
        {/* os dados entram na key: outra gravação (ex.: importação) recarrega o formulário */}
        <AreaTravada assunto="escalas" unidadeId={eu.unidade.id} herdadoDe={e.herdadoDe}>
        <Identificacao key={`i-${e.id}`} e={e} />
        <ServicosDaEscala key={`s-${e.id}`} escala={e} unidadeId={eu.unidade.id} />
        </AreaTravada>
        {/* a matriz mantém as marcações pendentes quando os serviços mudam: só a ficha entra na key */}
        <Matriz key={`m-${e.id}`} escala={e} unidadeId={eu.unidade.id} />
      </FichaPainel>
    </ProvedorDePendencias>
  );
}

/** Desativar pergunta antes (a escala some da lista); reativar não. */
function Situacao({ e }: { e: Escala }) {
  const queryClient = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const confirmar = useConfirmar();
  async function mudar() {
    if (e.ativa && !(await confirmar({ titulo: 'Desativar a escala?', texto: `${e.nome} some da lista.`, verbo: 'Desativar' }))) return;
    setErro(null);
    try {
      await mudarSituacaoEscala(e.id, !e.ativa);
      atualizarEscalas(queryClient);
    } catch (err) {
      setErro(mensagemDe(err));
    }
  }
  return (
    <>
      <Button type="button" variant="secundario" size="sm" onClick={() => void mudar()}>
        {e.ativa ? 'Desativar' : 'Reativar'}
      </Button>
      {erro && <p role="alert" className="w-full text-right text-sm text-alerta">{erro}</p>}
    </>
  );
}

/** Um campo Sim ou Não da configuração da escala (6.173, 6.285): o grupo leva o rótulo do campo, o botão ligado fica cheio (como no mockup) e a ajuda vem embaixo. */
function GrupoSimNao({ rotulo, valor, aoMudar, ajuda }: { rotulo: string; valor: boolean; aoMudar: (v: boolean) => void; ajuda: string }) {
  return (
    <div className="grid content-start gap-1.5 sm:col-span-2">
      <Label>{rotulo}</Label>
      <div role="group" aria-label={rotulo} className="inline-flex h-(--altura-controle) w-fit overflow-hidden rounded-controle border border-encaixe">
        {([true, false] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={valor === v}
            onClick={() => aoMudar(v)}
            className="min-w-18 border-r border-linha bg-superficie px-3.5 text-corpo font-medium text-tinta transition-colors last:border-r-0 hover:bg-passa aria-pressed:bg-tinta aria-pressed:text-superficie"
          >
            {v ? 'Sim' : 'Não'}
          </button>
        ))}
      </div>
      <p className="text-apoio text-apagado">{ajuda}</p>
    </div>
  );
}

function Identificacao({ e }: { e: Escala }) {
  const queryClient = useQueryClient();
  const [nome, setNome] = useState(e.nome);
  const [titulo, setTitulo] = useState(e.titulo);
  const [militaresDoc, setMilitares] = useState(e.militaresDoc);
  const [diasDoc, setDias] = useState(e.diasDoc);
  const [resumoPorMilitar, setResumo] = useState(e.resumoPorMilitar);
  const [servicoNoPdf, setServicoNoPdf] = useState(e.servicoNoPdf);
  const [distribuicao, setDistribuicao] = useState(e.distribuicao);
  const [assinante, setAssinante] = useState<Assinante | null>(e.assinante);
  const [assinanteFuncao, setAssinanteFuncao] = useState(e.assinanteFuncao ?? '');
  const [aviso, setAviso] = useState<{ erro: boolean; texto: string } | null>(null);
  const assinatura = () => JSON.stringify([nome.trim(), titulo.trim(), militaresDoc, diasDoc, resumoPorMilitar, servicoNoPdf, distribuicao, assinante?.militarId ?? null, assinanteFuncao.trim() || null]);
  // o último gravado (começa com o que veio do servidor): o que difere dele é alteração pendente
  const [salvo, setSalvo] = useState(() => JSON.stringify([e.nome, e.titulo, e.militaresDoc, e.diasDoc, e.resumoPorMilitar, e.servicoNoPdf, e.distribuicao, e.assinante?.militarId ?? null, e.assinanteFuncao?.trim() || null]));
  const sujo = assinatura() !== salvo;
  usePendencia('identificacao', sujo);
  const doServidor = JSON.stringify([e.nome, e.titulo, e.militaresDoc, e.diasDoc, e.resumoPorMilitar, e.servicoNoPdf, e.distribuicao, e.assinante?.militarId ?? null, e.assinanteFuncao?.trim() || null]);
  useSincronizar(doServidor, sujo, () => {
    setNome(e.nome);
    setTitulo(e.titulo);
    setMilitares(e.militaresDoc);
    setDias(e.diasDoc);
    setResumo(e.resumoPorMilitar);
    setServicoNoPdf(e.servicoNoPdf);
    setDistribuicao(e.distribuicao);
    setAssinante(e.assinante);
    setAssinanteFuncao(e.assinanteFuncao ?? '');
    setSalvo(doServidor);
  });

  const { salvando, travar } = useTrava();
  const salvar = travar(gravar);
  async function gravar() {
    setAviso(null);
    try {
      await editarEscala(e.id, { nome: nome.trim(), titulo: titulo.trim(), militaresDoc, diasDoc, resumoPorMilitar, servicoNoPdf, distribuicao, assinanteId: assinante?.militarId ?? null, assinanteFuncao: assinanteFuncao.trim() || null });
      setSalvo(assinatura());
      atualizarEscalas(queryClient);
      setAviso({ erro: false, texto: 'Alterações salvas.' });
    } catch (err) {
      setAviso({ erro: true, texto: mensagemDe(err) });
    }
  }

  return (
    <Secao titulo="Identificação e publicação">
      <form onSubmit={(e) => { e.preventDefault(); void salvar(); }} className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="es-nome">Nome</Label>
            <Input id="es-nome" value={nome} onChange={(ev) => setNome(ev.target.value)} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="es-titulo">Título no documento</Label>
            <Input id="es-titulo" value={titulo} onChange={(ev) => setTitulo(ev.target.value)} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="es-militares">Militares no documento</Label>
            <Selecao id="es-militares" value={militaresDoc} onChange={(ev) => setMilitares(MilitaresDoc.parse(ev.target.value))}>
              {/* 6.161.2: fala das vagas, e não dos militares: "todos" põe no documento também as vagas sem ninguém, com o traço */}
              <option value="todos">Todas as vagas, também as vazias</option>
              <option value="escalados">Só os escalados</option>
            </Selecao>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="es-dias">Dias no documento</Label>
            <Selecao id="es-dias" value={diasDoc} onChange={(ev) => setDias(DiasDoc.parse(ev.target.value))}>
              <option value="todos">Todos os dias</option>
              <option value="com_escalados">Só os dias com escalados</option>
            </Selecao>
          </div>
          <GrupoSimNao rotulo="Resumo por militar no documento" valor={resumoPorMilitar} aoMudar={setResumo} ajuda="Depois da tabela, uma linha por militar escalado, com os serviços dele no mês." />
          <GrupoSimNao rotulo="Informar o serviço do militar no PDF" valor={servicoNoPdf} aoMudar={setServicoNoPdf} ajuda="Acrescenta a coluna Serviço, depois da Matrícula, no PDF da escala e no da escala executada." />
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="es-distribuicao">Jeito de distribuir</Label>
            <Selecao id="es-distribuicao" value={distribuicao} onChange={(ev) => setDistribuicao(Distribuicao.parse(ev.target.value))}>
              <option value="pre_escala">Pré-escala (as escalas do Pronto)</option>
              <option value="rodada_de_cotas">Rodada de cotas (a escala dos oficiais)</option>
            </Selecao>
            <p className="text-apoio text-apagado">
              {distribuicao === 'rodada_de_cotas' ? 'Esta escala é montada na Escala dos oficiais: o JES é lançado à mão e o que sobra vai pela rodada, como Saldo. Ela não tem pré-escala.' : 'Esta escala é montada na Escala do mês, com a pré-escala.'}
            </p>
          </div>
          <QuemAssina assinante={assinante} funcao={assinanteFuncao} aoEscolher={setAssinante} aoMudarFuncao={setAssinanteFuncao} />
        </div>
        <AcoesDoBloco salvando={salvando} sujo={sujo} aviso={aviso} />
      </form>
    </Secao>
  );
}
