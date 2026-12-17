import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ROTULO_DA_TAG, tipoDoLink, type BaralhoDoQuiz, type ConteudoDaPasta, type InstrucaoDoMaterial, type MaterialNoAcervo, type QuemCriou } from 'contratos';
import { ArrowDown, ArrowUp, Ellipsis, ExternalLink, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { adaptarNome, apagarMaterial, apagarPasta, criarPasta, deixarDeEspalhar, destravarAdaptacao, espalhar, ordenarMateriais, renomearPasta, travarAdaptacao, usoDoMaterial, voltarAoNomeDeCima } from '@/api/acervo';
import { ErroApi, foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaDeBaixo, criarBaralho } from '@/api/quiz';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/componentes/ui/dropdown-menu';
import { Etiqueta } from '@/componentes/ui/etiqueta';
import { BaralhosDeBaixo } from '@/componentes/quiz/BaralhosDeBaixo';
import { CargaPorPlanilha } from '@/componentes/quiz/CargaPorPlanilha';
import { JanelaDoNome } from '@/componentes/quiz/JanelaDoNome';
import { PerguntasDoBaralho } from '@/componentes/quiz/PerguntasDoBaralho';
import { JanelaDoMaterial } from './JanelaDoMaterial';
import { IconeDoLink, JanelaDoVisor } from './VisorDoMaterial';
import { MaterialEmUso } from './MaterialEmUso';

/** "2º SGT QUIRINO · 1ª SB": quem criou e a unidade dona (a conta que saiu fica só com a unidade). */
export const quemCriouEmTexto = (q: QuemCriou) => (q.pessoa ? `${q.pessoa} · ${q.unidade}` : q.unidade);

/**
 * O que a pasta aberta tem: os materiais (só link, abrem em nova aba), os baralhos do quiz e, para quem monta, os botões de criar. As pastas de dentro ficam na árvore ao lado.
 * Quem criou aparece em tudo (ponto 3). O que é de uma unidade acima só se lê.
 */
export function PastaAberta({ unidadeId, conteudo }: { unidadeId: string; conteudo: ConteudoDaPasta }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [janela, setJanela] = useState<'pasta' | 'renomear' | 'adaptar' | 'material' | 'baralho' | null>(null);
  const [editando, setEditando] = useState<MaterialNoAcervo | null>(null);
  const [vendo, setVendo] = useState<MaterialNoAcervo | null>(null);
  const [emUso, setEmUso] = useState<{ material: MaterialNoAcervo; instrucoes: InstrucaoDoMaterial[] } | null>(null);
  const { pasta, podeMontar } = conteudo;
  const navigate = useNavigate();
  const falhou = (e: unknown) => {
    if (!foiCancelado(e)) avisar({ texto: mensagemDe(e), erro: true });
  };
  if (!pasta) {
    return (
      <section aria-label="Pasta aberta" className="grid content-start gap-3">
        <p className="text-corpo text-apagado">Escolha uma pasta ao lado para ver o que tem dentro.</p>
        {podeMontar && (
          <div>
            <Button type="button" variant="secundario" onClick={() => setJanela('pasta')}><Plus aria-hidden />Nova pasta</Button>
          </div>
        )}
        {janela === 'pasta' && <NovaPastaJanela unidadeId={unidadeId} paiId={null} aoFechar={() => setJanela(null)} />}
      </section>
    );
  }
  const aoGravar = (fn: () => Promise<unknown>, texto?: string) => async () => {
    try {
      await fn();
      if (texto) avisar({ texto });
    } catch (e) {
      falhou(e);
    }
  };
  const podeEspalhar = podeMontar && pasta.deBaixo && !pasta.espalhadaAquiId;
  // travar pede uma pasta que a unidade vê sem montar: a de baixo só depois de espalhada
  const podeTravar = !pasta.deBaixo || pasta.espalhadaPor !== null;
  const menuDaPasta = (pasta.podeAdaptar || podeTravar || podeEspalhar || pasta.espalhadaAquiId) && (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="discreto" size="icon-sm" aria-label="Ações da pasta"><Ellipsis aria-hidden className="size-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {pasta.podeAdaptar && <DropdownMenuItem onSelect={() => setJanela('adaptar')}>Adaptar nome</DropdownMenuItem>}
        {pasta.podeAdaptar && pasta.adaptadaAqui && <DropdownMenuItem onSelect={() => void aoGravar(() => voltarAoNomeDeCima(queryClient, unidadeId, pasta.id), 'Voltou ao nome de cima.')()}>Voltar ao nome de cima</DropdownMenuItem>}
        {podeTravar && !pasta.travadaAqui && <DropdownMenuItem onSelect={() => void aoGravar(() => travarAdaptacao(queryClient, unidadeId, pasta.id), 'Adaptação travada para as unidades de baixo.')()}>Travar adaptação</DropdownMenuItem>}
        {podeTravar && pasta.travadaAqui && <DropdownMenuItem onSelect={() => void aoGravar(() => destravarAdaptacao(queryClient, unidadeId, pasta.id), 'Adaptação destravada.')()}>Destravar adaptação</DropdownMenuItem>}
        {podeEspalhar && <DropdownMenuItem onSelect={() => void aoGravar(() => espalhar(queryClient, unidadeId, { pastaId: pasta.id }), 'Pasta espalhada para as suas unidades.')()}>Espalhar</DropdownMenuItem>}
        {pasta.espalhadaAquiId && <DropdownMenuItem onSelect={() => void aoGravar(() => deixarDeEspalhar(queryClient, pasta.espalhadaAquiId!), 'Deixou de espalhar.')()}>Deixar de espalhar</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  // criar dentro de uma pasta de baixo a API não aceita (só dentro da da unidade ou de cima)
  const podeCriar = podeMontar && !pasta.deBaixo;
  const apagarEssaPasta = async () => {
    if (!(await confirmar({ titulo: `Apagar a pasta ${pasta.nome}?`, texto: 'Só se apaga a pasta vazia.', verbo: 'Apagar', perigoso: true }))) return;
    try {
      await apagarPasta(queryClient, pasta.id);
      avisar({ texto: 'Pasta apagada.' });
      // volta para a pasta de cima (ou a raiz): a apagada já não existe
      const acima = conteudo.caminho[conteudo.caminho.length - 2];
      void navigate({ to: '/instrucoes/acervo', search: acima ? { pasta: acima.id } : {} });
    } catch (e) {
      falhou(e);
    }
  };
  const tirar = async (m: MaterialNoAcervo) => {
    try {
      // uma confirmação só: em uso, a janela com a lista (que já pede o "Apagar mesmo assim"); sem uso, a de sempre
      const usam = await usoDoMaterial(m.id);
      if (usam.length) return setEmUso({ material: m, instrucoes: usam });
      if (!(await confirmar({ titulo: `Apagar o material ${m.titulo}?`, texto: 'As instruções que já terminaram e usam este material passam a mostrar "material apagado".', verbo: 'Apagar', perigoso: true }))) return;
      await apagarMaterial(queryClient, m.id);
    } catch (e) {
      // usado em instrução em andamento ou futura: a lista e a confirmação (6.245.3)
      const instrucoes = e instanceof ErroApi && e.status === 409 ? (e.corpo as { instrucoes?: InstrucaoDoMaterial[] } | null)?.instrucoes : undefined;
      if (instrucoes?.length) setEmUso({ material: m, instrucoes });
      else falhou(e);
    }
  };
  const mover = async (i: number, passo: -1 | 1) => {
    const ids = conteudo.materiais.map((m) => m.id);
    [ids[i], ids[i + passo]] = [ids[i + passo]!, ids[i]!];
    try {
      await ordenarMateriais(queryClient, pasta.id, ids);
    } catch (e) {
      falhou(e);
    }
  };
  return (
    <section aria-labelledby="pasta-aberta" className="grid min-w-0 content-start gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 id="pasta-aberta" className="font-cond text-bloco font-semibold">{pasta.nome}</h2>
          <p className="text-apoio text-apagado">{`Pasta de ${quemCriouEmTexto(pasta.quemCriou)}`}</p>
          {pasta.nomeOriginal && <p className="text-apoio text-apagado">{`Adaptada pela ${pasta.adaptadoPor} · original: ${pasta.nomeOriginal}`}</p>}
          {pasta.travada && <p className="text-apoio text-apagado">{`Adaptação travada pela ${pasta.travadaPor}`}</p>}
          {pasta.espalhadaPor && <p className="text-apoio text-apagado">{`Espalhada pela ${pasta.espalhadaPor} · de ${pasta.dona}`}</p>}
        </div>
        {podeMontar && menuDaPasta}
        {pasta.podeMudar && (
          <>
            <Button type="button" variant="discreto" onClick={() => setJanela('renomear')}><Pencil aria-hidden />Renomear</Button>
            <Button type="button" variant="discreto" onClick={() => void apagarEssaPasta()}><Trash2 aria-hidden />Apagar pasta</Button>
          </>
        )}
      </div>
      {podeCriar && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secundario" onClick={() => setJanela('pasta')}><Plus aria-hidden />Nova pasta</Button>
          <Button type="button" variant="secundario" onClick={() => setJanela('material')}><Plus aria-hidden />Novo material</Button>
          <Button type="button" variant="secundario" onClick={() => setJanela('baralho')}><Plus aria-hidden />Novo baralho</Button>
        </div>
      )}
      {conteudo.materiais.length === 0 && conteudo.baralhos.length === 0 && <p className="text-corpo text-apagado">Nada nesta pasta ainda.</p>}
      {conteudo.materiais.length > 0 && (
        <ul aria-label="Materiais" className="grid gap-2">
          {conteudo.materiais.map((m, i) => (
            <li key={m.id} className="grid gap-1 rounded-superficie border border-linha bg-superficie p-3">
              <div className="flex flex-wrap items-center gap-2">
                {tipoDoLink(m.link).tipo === 'outro' ? (
                  <a href={m.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 flex-1 items-center gap-2 font-cond text-nome font-semibold hover:underline">
                    <span className="truncate">{m.titulo}</span>
                    <ExternalLink aria-hidden className="size-4 shrink-0 text-apagado" />
                  </a>
                ) : (
                  // o tipo reconhecido (vídeo, Drive, imagem, PDF) abre aqui, na tela; a janela tem o "Abrir em nova aba"
                  <button type="button" aria-label={`Ver ${m.titulo}`} onClick={() => setVendo(m)} className="inline-flex min-w-0 flex-1 items-center gap-2 text-left font-cond text-nome font-semibold hover:underline">
                    <span className="truncate">{m.titulo}</span>
                    <IconeDoLink link={m.link} className="size-4 shrink-0 text-apagado" />
                  </button>
                )}
                {m.deBaixo && <Etiqueta tipo="neutra">de baixo</Etiqueta>}
                {m.espalhadoPor && <Etiqueta tipo="neutra">{`espalhado pela ${m.espalhadoPor}`}</Etiqueta>}
                {podeMontar && m.deBaixo && !m.espalhadoAquiId && <Button type="button" variant="discreto" aria-label={`Espalhar ${m.titulo}`} onClick={() => void aoGravar(() => espalhar(queryClient, unidadeId, { materialId: m.id }), 'Material espalhado para as suas unidades.')()}>Espalhar</Button>}
                {m.espalhadoAquiId && <Button type="button" variant="discreto" aria-label={`Deixar de espalhar ${m.titulo}`} onClick={() => void aoGravar(() => deixarDeEspalhar(queryClient, m.espalhadoAquiId!), 'Deixou de espalhar.')()}>Deixar de espalhar</Button>}
                {m.podeMudar && (
                  <>
                    {pasta.podeMudar && conteudo.materiais.length > 1 && (
                      <>
                        <Button type="button" variant="discreto" size="icon-sm" aria-label={`Subir ${m.titulo}`} disabled={i === 0} onClick={() => void mover(i, -1)}><ArrowUp aria-hidden /></Button>
                        <Button type="button" variant="discreto" size="icon-sm" aria-label={`Descer ${m.titulo}`} disabled={i === conteudo.materiais.length - 1} onClick={() => void mover(i, 1)}><ArrowDown aria-hidden /></Button>
                      </>
                    )}
                    <Button type="button" variant="discreto" size="icon-sm" aria-label={`Editar ${m.titulo}`} onClick={() => setEditando(m)}><Pencil aria-hidden /></Button>
                    <Button type="button" variant="discreto" size="icon-sm" aria-label={`Apagar ${m.titulo}`} onClick={() => void tirar(m)}><Trash2 aria-hidden /></Button>
                  </>
                )}
              </div>
              {m.descricao && <p className="text-corpo">{m.descricao}</p>}
              <div className="flex flex-wrap items-center gap-2 text-apoio text-apagado">
                {m.tags.map((t) => <Etiqueta key={t} tipo="neutra">{ROTULO_DA_TAG[t]}</Etiqueta>)}
                <span>{quemCriouEmTexto(m.quemCriou)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {conteudo.baralhos.length > 0 && (
        <ul aria-label="Baralhos" className="grid gap-2">
          {conteudo.baralhos.map((b) => <Baralho key={b.id} id={b.id} nome={b.nome} quem={b.quemCriou} podeMexer={b.podeMudar} />)}
        </ul>
      )}
      {podeCriar && <DeBaixo unidadeId={unidadeId} pasta={{ id: pasta.id, nome: pasta.nome }} />}
      {janela === 'pasta' && <NovaPastaJanela unidadeId={unidadeId} paiId={pasta.id} aoFechar={() => setJanela(null)} />}
      {janela === 'renomear' && <JanelaDoNome titulo="Renomear a pasta" rotulo="Nome da pasta" verbo="Salvar" inicial={pasta.nome} aoFechar={() => setJanela(null)} aoGravar={async (nome) => void (await renomearPasta(queryClient, pasta.id, nome))} />}
      {janela === 'adaptar' && <JanelaDoNome titulo="Adaptar o nome" rotulo="Nome para a sua unidade e as de baixo" verbo="Adaptar" inicial={pasta.nome} aoFechar={() => setJanela(null)} aoGravar={async (nome) => void (await adaptarNome(queryClient, unidadeId, pasta.id, nome))} />}
      {janela === 'material' && <JanelaDoMaterial unidadeId={unidadeId} pastaId={pasta.id} aoFechar={() => setJanela(null)} />}
      {vendo && <JanelaDoVisor titulo={vendo.titulo} link={vendo.link} aoFechar={() => setVendo(null)} />}
      {emUso && <MaterialEmUso titulo={emUso.material.titulo} instrucoes={emUso.instrucoes} aoApagarMesmoAssim={async () => void (await apagarMaterial(queryClient, emUso.material.id, true))} aoFechar={() => setEmUso(null)} />}
      {editando && <JanelaDoMaterial unidadeId={unidadeId} pastaId={pasta.id} material={editando} aoFechar={() => setEditando(null)} />}
      {janela === 'baralho' && <JanelaDoNome titulo="Novo baralho" rotulo="Nome do baralho" verbo="Criar o baralho" aoFechar={() => setJanela(null)} aoGravar={async (nome) => void (await criarBaralho(queryClient, { pastaId: pasta.id, nome, unidadeId }))} />}
    </section>
  );
}

function NovaPastaJanela({ unidadeId, paiId, aoFechar }: { unidadeId: string; paiId: string | null; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  return <JanelaDoNome titulo="Nova pasta" rotulo="Nome da pasta" verbo="Criar a pasta" aoFechar={aoFechar} aoGravar={async (nome) => void (await criarPasta(queryClient, unidadeId, { nome, pastaPaiId: paiId }))} />;
}

function Baralho({ id, nome, quem, podeMexer }: { id: string; nome: string; quem: QuemCriou; podeMexer: boolean }) {
  const [perguntas, setPerguntas] = useState(false);
  const [carregando, setCarregando] = useState(false);
  return (
    <li className="grid gap-3 rounded-superficie border border-linha bg-superficie p-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 grow basis-56">
          <h3 className="font-cond text-nome font-semibold">{nome}</h3>
          <p className="text-apoio text-apagado">{`Baralho do quiz · ${quemCriouEmTexto(quem)}`}</p>
        </div>
        {podeMexer && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="discreto" aria-expanded={perguntas} onClick={() => setPerguntas((x) => !x)}>{perguntas ? 'Esconder perguntas' : 'Ver perguntas'}</Button>
            <Button type="button" variant="secundario" onClick={() => setCarregando(true)}><FileUp aria-hidden />Carregar planilha</Button>
          </div>
        )}
      </div>
      {perguntas && <PerguntasDoBaralho baralhoId={id} />}
      {carregando && <CargaPorPlanilha baralho={{ id, nome } as BaralhoDoQuiz} aoFechar={() => setCarregando(false)} />}
    </li>
  );
}

function DeBaixo({ unidadeId, pasta }: { unidadeId: string; pasta: { id: string; nome: string } }) {
  const deBaixo = useQuery(consultaDeBaixo(pasta.id, unidadeId)).data;
  const [vendo, setVendo] = useState(false);
  if (!deBaixo?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-linha pt-3">
      <p className="text-corpo">{`Baralhos das unidades de baixo: ${deBaixo.length}.`}</p>
      <Button type="button" variant="secundario" onClick={() => setVendo(true)}>Ver e pegar</Button>
      {vendo && <BaralhosDeBaixo pasta={pasta} unidadeId={unidadeId} baralhos={deBaixo} aoFechar={() => setVendo(false)} />}
    </div>
  );
}
