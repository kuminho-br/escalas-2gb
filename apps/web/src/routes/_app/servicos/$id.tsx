import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { MSG_SO_ORDINARIO_SEM_ESCALA, NOME_DE_QUEM_TIRA, NOME_DO_PAPEL, QuemTira, TipoServico, type Servico } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaEscalas } from '@/api/escalas';
import { useTravadoPor } from '@/api/travas';
import { consultaItensDoEse, marcarServicoNoEse } from '@/api/ese';
import { atualizarServicos, consultaServico, editarServico, mudarSituacaoServico } from '@/api/servicos';
import { AreaTravada } from '@/componentes/AreaTravada';
import { AcoesDoBloco, ProvedorDePendencias, usePendencia, useTrava, useSincronizar } from '@/componentes/AlteracoesPendentes';
import { FichaPainel } from '@/componentes/ListaDetalhe';
import { AcoesDoItem, AvisosDaAdaptacao } from '@/componentes/Adaptacao';
import { AvisoDeHerdado } from '@/componentes/MarcaDeHerdado';
import { Secao } from '@/componentes/militares/Secao';
import { CampoDoEse } from '@/componentes/ese/CampoDoEse';
import { Turnos } from '@/componentes/servicos/Turnos';
import { Selecao } from '@/componentes/Selecao';
import { SeletorDeCor } from '@/componentes/SeletorDeCor';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { opcoesDoTipo } from '@/lib/ese';
import { NOME_TIPO, resumoDoServico } from '@/lib/servicos';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Espera } from '@/componentes/resposta/Espera';

export const Route = createFileRoute('/_app/servicos/$id')({
  component: Ficha,
});

function Ficha() {
  const { id } = Route.useParams();
  const { eu } = Route.useRouteContext();
  const { data: s, error, isPending } = useQuery(consultaServico(id, eu.unidade.id));
  const travado = useTravadoPor(eu.unidade.id, 'servicos');
  if (isPending) return <Espera className="p-4" />;
  if (error) return <p role="alert" className="p-4 text-alerta">{mensagemDe(error)}</p>;
  return (
    <ProvedorDePendencias>
      <FichaPainel titulo={s.nome} voltarPara="/servicos" etiqueta={s.ativo ? undefined : 'desativado'} resumo={resumoDoServico(s)} aviso={<><AvisoDeHerdado sigla={s.herdadoDe} /><AvisosDaAdaptacao tipo="servicos" id={s.id} ficha={s} herdadoDe={s.herdadoDe} /></>} acoes={<>{s.papeis?.length || travado || s.herdadoDe ? null : <Situacao key={`s-${s.id}`} s={s} />}<AcoesDoItem tipo="servicos" id={s.id} nome={s.nome} ficha={s} herdadoDe={s.herdadoDe} /></>}>
        {/* só o id entra na key: outra gravação (ex.: importação) recarrega os campos sem perder a edição pendente */}
        <AreaTravada assunto="servicos" unidadeId={eu.unidade.id} herdadoDe={s.herdadoDe}>
        <Identificacao key={`i-${s.id}`} s={s} />
        {/* 6.264.1: a equivalência no ESE grava ao escolher, por rota própria: fica fora do formulário da identificação */}
        <EquivalenciaNoEse s={s} />
        {/* só o serviço entra na key: cada linha de turno recomeça sozinha quando os dados dela mudam, e a edição pendente de outra linha continua */}
        <Turnos key={`t-${s.id}`} servico={s} />
        </AreaTravada>
        <UsadoEm s={s} unidadeId={eu.unidade.id} />
      </FichaPainel>
    </ProvedorDePendencias>
  );
}

/** Desativar pergunta antes (o serviço some da lista); reativar não. */
function Situacao({ s }: { s: Servico }) {
  const queryClient = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const confirmar = useConfirmar();
  async function mudar() {
    if (s.ativo && !(await confirmar({ titulo: 'Desativar o serviço?', texto: `${s.nome} some da lista e continua nas escalas que já o reúnem.`, verbo: 'Desativar' }))) return;
    setErro(null);
    try {
      await mudarSituacaoServico(s.id, !s.ativo);
      atualizarServicos(queryClient);
    } catch (err) {
      setErro(mensagemDe(err));
    }
  }
  return (
    <>
      <Button type="button" variant="secundario" size="sm" onClick={() => void mudar()}>
        {s.ativo ? 'Desativar' : 'Reativar'}
      </Button>
      {erro && <p role="alert" className="w-full text-right text-sm text-alerta">{erro}</p>}
    </>
  );
}

function Identificacao({ s }: { s: Servico }) {
  const queryClient = useQueryClient();
  /** 6.307.3: o papel que o serviço cumpre (o que o protege no lugar do nome): não se desativa e precisa ser ordinário */
  const papel = s.papeis?.[0] ?? null;
  const [nome, setNome] = useState(s.nome);
  const [tipo, setTipo] = useState<TipoServico>(s.tipo);
  const [operacao, setOperacao] = useState(s.operacao ?? '');
  const [rotulo, setRotulo] = useState(s.rotuloImpressao ?? '');
  const [cor, setCor] = useState(s.cor);
  const [tira, setTira] = useState(s.tiraDoExpediente);
  const [semEscala, setSemEscala] = useState(s.semEscala);
  // 6.174: considera o voluntariado (RN-141): a opção é do cadastro do serviço, de qualquer tipo
  const [considera, setConsidera] = useState(s.consideraVoluntariado);
  // 6.265 (RN-174): quem tira o serviço, pela jornada; as recusas e as marcas da Grade leem esta marca, e não o nome do serviço
  const [quemTira, setQuemTira] = useState<QuemTira>(s.quemTira ?? 'ambas');
  // o Expediente da pré-escala é sempre sem escala (a API recusa tirar a marca). Fora do ordinário a caixa não liga; a marcada que muda de tipo ainda se desliga (sem desligar, a API recusa)
  const soOrdinario = tipo !== 'ordinario';
  const marcaTravada = !!s.administrativo || (soOrdinario && !semEscala);
  const [aviso, setAviso] = useState<{ erro: boolean; texto: string } | null>(null);
  const dados = () => ({ nome: nome.trim(), tipo, operacao: tipo === 'diaria' ? operacao.trim() || null : null, rotuloImpressao: rotulo.trim() || null, cor, tiraDoExpediente: tira, semEscala, consideraVoluntariado: considera, quemTira });
  const assinatura = (d: ReturnType<typeof dados>) => JSON.stringify([d.nome, d.tipo, d.operacao, d.rotuloImpressao, d.cor, d.tiraDoExpediente, d.semEscala, d.consideraVoluntariado, d.quemTira]);
  // o último gravado (começa com o que veio do servidor): o que difere dele é alteração pendente
  const [salvo, setSalvo] = useState(() => assinatura({ nome: s.nome, tipo: s.tipo, operacao: s.operacao, rotuloImpressao: s.rotuloImpressao, cor: s.cor, tiraDoExpediente: s.tiraDoExpediente, semEscala: s.semEscala, consideraVoluntariado: s.consideraVoluntariado, quemTira: s.quemTira ?? 'ambas' }));
  const sujo = assinatura(dados()) !== salvo;
  usePendencia('identificacao', sujo);
  const doServidor = assinatura({ nome: s.nome, tipo: s.tipo, operacao: s.operacao, rotuloImpressao: s.rotuloImpressao, cor: s.cor, tiraDoExpediente: s.tiraDoExpediente, semEscala: s.semEscala, consideraVoluntariado: s.consideraVoluntariado, quemTira: s.quemTira ?? 'ambas' });
  useSincronizar(doServidor, sujo, () => {
    setNome(s.nome);
    setTipo(s.tipo);
    setOperacao(s.operacao ?? '');
    setRotulo(s.rotuloImpressao ?? '');
    setCor(s.cor);
    setTira(s.tiraDoExpediente);
    setSemEscala(s.semEscala);
    setConsidera(s.consideraVoluntariado);
    setQuemTira(s.quemTira ?? 'ambas');
    setSalvo(doServidor);
  });

  const { salvando, travar } = useTrava();
  const salvar = travar(gravar);
  async function gravar() {
    setAviso(null);
    try {
      await editarServico(s.id, dados());
      setSalvo(assinatura(dados()));
      atualizarServicos(queryClient);
      setAviso({ erro: false, texto: 'Alterações salvas.' });
    } catch (err) {
      setAviso({ erro: true, texto: mensagemDe(err) });
    }
  }

  return (
    <Secao titulo="Identificação">
      <form onSubmit={(e) => { e.preventDefault(); void salvar(); }} className="grid gap-3">
        {papel && <p className="text-sm text-apagado">É o {NOME_DO_PAPEL[papel]} desta unidade: não se desativa e precisa ser do tipo Ordinário.</p>}
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <div className="grid gap-1.5">
            <Label htmlFor="sv-nome">Nome</Label>
            <Input id="sv-nome" value={nome} onChange={(e) => setNome(e.target.value)} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="sv-tipo">Tipo</Label>
            <Selecao id="sv-tipo" value={tipo} onChange={(e) => setTipo(TipoServico.parse(e.target.value))} disabled={!!papel && s.tipo === 'ordinario'}>
              {TipoServico.options.map((t) => <option key={t} value={t}>{NOME_TIPO[t]}</option>)}
            </Selecao>
          </div>
        </div>
        <div className={tipo === 'diaria' ? 'grid gap-3 sm:grid-cols-[1fr_1fr_auto]' : 'grid gap-3 sm:grid-cols-[1fr_auto]'}>
          {tipo === 'diaria' && (
            <div className="grid gap-1.5">
              <Label htmlFor="sv-operacao">Operação</Label>
              <Input id="sv-operacao" value={operacao} onChange={(e) => setOperacao(e.target.value)} />
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="sv-rotulo">Nome na impressão</Label>
            <Input id="sv-rotulo" value={rotulo} placeholder={nome} onChange={(e) => setRotulo(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="sv-cor">Cor</Label>
            <SeletorDeCor id="sv-cor" valor={cor} aoMudar={setCor} />
          </div>
        </div>
        <div className="grid gap-1.5 sm:max-w-xs">
          <Label htmlFor="sv-quem-tira">Quem tira</Label>
          <Selecao id="sv-quem-tira" value={quemTira} onChange={(e) => setQuemTira(QuemTira.parse(e.target.value))} aria-describedby="sv-quem-tira-ajuda">
            {QuemTira.options.map((q) => <option key={q} value={q}>{NOME_DE_QUEM_TIRA[q]}</option>)}
          </Selecao>
          <p id="sv-quem-tira-ajuda" className="text-apoio text-apagado">Quem pode ser escalado neste serviço, pela jornada.</p>
        </div>
        <div className="grid gap-1">
          <label htmlFor="sv-sem-escala" className="flex items-center gap-2 text-sm font-medium">
            <Checkbox id="sv-sem-escala" checked={semEscala} disabled={marcaTravada} onChange={(e) => setSemEscala(e.target.checked)} aria-describedby="sv-sem-escala-ajuda" />
            Não usa escala nem guarnição
          </label>
          <p id="sv-sem-escala-ajuda" className="text-apoio text-apagado">{soOrdinario ? MSG_SO_ORDINARIO_SEM_ESCALA : 'Lançado direto no dia, sem escala nem guarnição.'}</p>
        </div>
        <div className="grid gap-1">
          <label htmlFor="sv-tira" className="flex items-center gap-2 text-sm font-medium">
            <Checkbox id="sv-tira" checked={tira} onChange={(e) => setTira(e.target.checked)} aria-describedby="sv-tira-ajuda" />
            Pode tirar o militar do ADM do expediente
          </label>
          <p id="sv-tira-ajuda" className="text-apoio text-apagado">Ligada: lançar este serviço no horário do expediente tira o militar do expediente do dia, depois de confirmar. Desligada: é choque.</p>
        </div>
        <div className="grid gap-1">
          <label htmlFor="sv-considera" className="flex items-center gap-2 text-sm font-medium">
            <Checkbox id="sv-considera" checked={considera} onChange={(e) => setConsidera(e.target.checked)} aria-describedby="sv-considera-ajuda" />
            Considera o voluntariado
          </label>
          <p id="sv-considera-ajuda" className="text-apoio text-apagado">Ligada: na escolha do militar, quem não marcou o horário no voluntariado fica à parte, e os horários deste serviço cortam os blocos do dia nas escalas marcadas. Desligada: o voluntariado não conta.</p>
        </div>
        <AcoesDoBloco salvando={salvando} sujo={sujo} aviso={aviso} />
      </form>
    </Secao>
  );
}

/** A categoria que o serviço tem no ESE (6.264.1). Vazio quer dizer que o serviço não vai ao ESE. */
function EquivalenciaNoEse({ s }: { s: Servico }) {
  const queryClient = useQueryClient();
  const itens = useQuery(consultaItensDoEse);
  return (
    <Secao titulo="ESE">
      <CampoDoEse
        id="sv-ese-categoria"
        rotulo="Categoria (ESE)"
        valor={s.eseCategoriaId ?? null}
        opcoes={itens.data && opcoesDoTipo(itens.data, 'categoria', s.eseCategoriaId ?? null)}
        className="sm:max-w-sm"
        ajuda="A categoria deste serviço no ESE. Sem escolha, o serviço não vai ao ESE."
        aoEscolher={async (itemId) => {
          await marcarServicoNoEse(s.id, itemId);
          atualizarServicos(queryClient);
        }}
      />
    </Secao>
  );
}

/** As escalas da unidade que reúnem este serviço (a ligação é pelo nome, que é único na unidade). */
function UsadoEm({ s, unidadeId }: { s: Servico; unidadeId: string }) {
  const escalas = useQuery(consultaEscalas(unidadeId));
  if (!escalas.data) return null;
  const reunem = escalas.data.filter((e) => e.servicos.includes(s.nome));
  return (
    <Secao titulo="Onde é usado">
      {reunem.length === 0 ? (
        <p className="text-sm text-apagado">Ainda não está em nenhuma escala.</p>
      ) : (
        <ul className="grid gap-1.5 text-sm">
          {reunem.map((e) => (
            <li key={e.id} className="flex items-center gap-2">
              <Link to="/escalas/$id" params={{ id: e.id }} className="font-medium text-vinho-texto hover:underline">{e.nome}</Link>
              {!e.ativa && <span className="rounded border border-linha px-1.5 text-xs">desativada</span>}
            </li>
          ))}
        </ul>
      )}
    </Secao>
  );
}
