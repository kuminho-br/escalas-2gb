import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import type { AcessoDoMilitar, FichaMilitar, Papel, SituacaoDoAcesso } from 'contratos';
import { useState } from 'react';
import { atualizarAcesso, consultaAcesso, darPapel, delegarGestor, desativarAcesso, encerrarPapel, gerarSenhaProvisoria } from '@/api/acesso';
import { camposDe, ErroApi, mensagemDe } from '@/api/cliente';
import { consultaUnidadesDaBusca } from '@/api/consulta';
import { consultaEu } from '@/api/eu';
import { Campo } from '@/componentes/Campo';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { hoje } from '@/lib/meses';
import { mensagemDoPrimeiroAcesso } from '@/lib/primeiro-acesso';
import { nomeDoPapel } from '@/lib/papeis';
import { dataBr, Secao } from './Secao';
import { useConfirmar } from '@/componentes/resposta/useConfirmar';
import { Espera } from '@/componentes/resposta/Espera';

const SEM_EMAIL = 'Preencha o e-mail institucional para dar acesso.';

/** O nome do nível na lista: a delegação (6.100) diz quem delegou e, se tem fim, até quando ("Gestor (delegado por 1º SGT ALFA, até 31/12)"). */
function nomeDoNivel(p: AcessoDoMilitar['papeis'][number]): string {
  if (!p.delegadoPor) return nomeDoPapel(p.papel);
  return `${nomeDoPapel(p.papel)} (delegado por ${p.delegadoPor.nome}${p.ate ? `, até ${dataBr(p.ate).slice(0, 5)}` : ''})`;
}

const dataDoInstante = (iso: string) => dataBr(new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'America/Recife' }));

function textoDaSituacao(a: AcessoDoMilitar): string {
  const s: SituacaoDoAcesso = a.situacao;
  if (s === 'provisoria') return a.senhaProvisoriaAte ? `Senha provisória até ${dataDoInstante(a.senhaProvisoriaAte)}` : 'Senha provisória';
  return { 'sem-acesso': 'Sem acesso', 'provisoria-vencida': 'Senha provisória vencida', ativo: 'Ativo', desativado: 'Desativado' }[s];
}

/** Acesso ao sistema: a situação da conta, a senha provisória, desativar e os papéis (dar e encerrar). */
export function AcessoAoSistema({ ficha }: { ficha: FichaMilitar }) {
  const queryClient = useQueryClient();
  const confirmar = useConfirmar();
  const router = useRouter();
  const { data: acesso, error } = useQuery(consultaAcesso(ficha.id));
  const [erro, setErro] = useState<string | null>(null);
  const [senha, setSenha] = useState<{ senha: string; validaAte: string } | null>(null);
  const [copiada, setCopiada] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [campos, setCampos] = useState<Record<string, string>>({});
  // um formulário por vez: dar um nível de acesso ou encerrar um deles (os outros botões ficam desligados enquanto um está aberto)
  const [aberto, setAberto] = useState<{ tipo: 'dar' } | { tipo: 'encerrar'; papelId: string } | null>(null);

  // 6.93.2: quem não pode dar nível de acesso (403: sem nível na lotação do militar, como a dona do Pecúlio sobre o 2º GB) não vê o bloco; os outros erros seguem com a mensagem
  if (error instanceof ErroApi && error.status === 403) return null;
  if (error) return <Secao titulo="Acesso ao sistema"><p role="alert" className="text-sm text-alerta">{mensagemDe(error)}</p></Secao>;
  if (!acesso) return <Secao titulo="Acesso ao sistema"><Espera /></Secao>;

  // abrir ou fechar um formulário limpa o erro do anterior (ele não sobra na tela nem cai no campo do outro)
  const mudarFormulario = (novo: typeof aberto) => {
    setErro(null);
    setCampos({});
    setAberto(novo);
  };

  /** Devolve se deu certo: o formulário só fecha quando deu. */
  async function agir(fn: () => Promise<unknown>): Promise<boolean> {
    setErro(null);
    setCampos({});
    setOcupado(true);
    try {
      await fn();
      await atualizarAcesso(queryClient, ficha.id);
      // dar ou encerrar um nível muda as unidades do seletor do topo (e a Minha ficha de quem está olhando): sem recarregar a página
      try {
        await queryClient.fetchQuery({ ...consultaEu, staleTime: 0 });
        await router.invalidate();
      } catch {
        // o seletor se atualiza na próxima carga; o que foi gravado já valeu
      }
      return true;
    } catch (e) {
      setErro(mensagemDe(e));
      setCampos(camposDe(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }
  const gerar = () => agir(async () => setSenha(await gerarSenhaProvisoria(ficha.id)));
  const desativar = async () => {
    if (!(await confirmar({ titulo: 'Desativar o acesso?', texto: 'A pessoa deixa de entrar e as sessões abertas se encerram.', verbo: 'Desativar' }))) return;
    return agir(() => desativarAcesso(ficha.id));
  };
  // a mensagem pronta para o WhatsApp (6.131): o link é o endereço do próprio site (vale para a produção e para o Laboratório), e o e-mail é o de entrada da pessoa
  const mensagem = senha && acesso.email ? mensagemDoPrimeiroAcesso({ link: window.location.origin, email: acesso.email, senha: senha.senha, validaAte: senha.validaAte }) : null;
  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensagem ?? senha!.senha);
      setCopiada(true);
    } catch {
      // o navegador recusou: a mensagem fica selecionável na caixa, e a pessoa copia à mão
      setCopiada(false);
    }
  }
  const fecharSenha = () => {
    setSenha(null);
    setCopiada(false);
  };

  return (
    <Secao titulo="Acesso ao sistema">
      <div className="grid gap-3">
        <p className="text-sm"><span className="text-apagado">Situação: </span><strong>{textoDaSituacao(acesso)}</strong></p>
        <p className="text-sm [overflow-wrap:anywhere]"><span className="text-apagado">E-mail de entrada: </span>{acesso.email ?? '—'}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" disabled={!acesso.podeGerarSenha || ocupado} onClick={() => void gerar()}>Gerar senha provisória</Button>
          {acesso.podeDesativar && acesso.situacao !== 'sem-acesso' && acesso.situacao !== 'desativado' && (
            <Button type="button" variant="secundario" disabled={ocupado} onClick={() => void desativar()}>Desativar acesso</Button>
          )}
        </div>
        {!acesso.email && <p className="text-sm text-pendencia">{SEM_EMAIL}</p>}
        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}

        <h4 className="mt-2 font-cond text-base font-semibold">Níveis de acesso</h4>
        {acesso.papeis.length === 0 ? (
          <p className="text-sm text-apagado">Nenhum nível de acesso.</p>
        ) : (
          <ul className="grid gap-1.5">
            {acesso.papeis.map((p) => (
              <LinhaDoPapel
                key={p.id}
                p={p}
                aberto={aberto?.tipo === 'encerrar' && aberto.papelId === p.id}
                desligado={aberto !== null}
                aoAbrir={() => mudarFormulario({ tipo: 'encerrar', papelId: p.id })}
                aoFechar={() => mudarFormulario(null)}
                aoEncerrar={async (ate) => {
                  if (await agir(() => encerrarPapel(p.id, ate))) mudarFormulario(null);
                }}
              />
            ))}
          </ul>
        )}
        {(acesso.papeisQuePodeDar.length > 0 || acesso.podeDelegar) && (
          <DarPapel
            acesso={acesso}
            erros={campos}
            aberto={aberto?.tipo === 'dar'}
            desligado={aberto?.tipo === 'encerrar'}
            aoAbrir={() => mudarFormulario({ tipo: 'dar' })}
            aoFechar={() => mudarFormulario(null)}
            aoDar={async (d) => {
              // "Gestor delegado" não é um nível de verdade: vai pela rota da delegação, sem o campo do nível
              const { papel, ...resto } = d;
              if (await agir(() => (papel === 'delegado' ? delegarGestor(ficha.id, resto) : darPapel(ficha.id, { ...resto, papel })))) mudarFormulario(null);
            }}
          />
        )}
      </div>

      <Dialog open={senha !== null} onOpenChange={(aberto) => { if (!aberto) fecharSenha(); }}>
        <DialogContent onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Senha provisória</DialogTitle>
            <DialogDescription>Entregue à pessoa agora: ela aparece só uma vez. Ao entrar, a pessoa cria a própria senha.</DialogDescription>
          </DialogHeader>
          {senha && (
            <div className="grid gap-3">
              <div className="grid gap-1">
                <p className="font-mono text-2xl font-semibold tracking-wide">{senha.senha}</p>
                <p className="text-sm text-apagado">Vale até {dataDoInstante(senha.validaAte)}</p>
              </div>
              {/* a mensagem que o "Copiar" leva, à vista para conferir antes de colar; quebra a linha (um e-mail comprido não rola para o lado) e é selecionável se a cópia falhar */}
              {mensagem && (
                <div className="grid gap-1.5">
                  <p id="mensagem-whatsapp-rotulo" className="text-apoio text-apagado">Para colar no WhatsApp</p>
                  <div role="region" aria-labelledby="mensagem-whatsapp-rotulo" className="rounded-controle border border-linha bg-passa px-3 py-2.5 text-apoio leading-relaxed whitespace-pre-wrap select-all [overflow-wrap:anywhere]">
                    {mensagem}
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="secundario" onClick={() => void copiar()}>{copiada ? 'Copiada' : 'Copiar'}</Button>
            <Button type="button" onClick={fecharSenha}>Já entreguei</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Secao>
  );
}

function LinhaDoPapel({ p, aberto, desligado, aoAbrir, aoFechar, aoEncerrar }: {
  p: AcessoDoMilitar['papeis'][number];
  aberto: boolean;
  /** há outro formulário aberto (ou este): o botão "Encerrar" fica desligado */
  desligado: boolean;
  aoAbrir: () => void;
  aoFechar: () => void;
  aoEncerrar: (ate: string) => Promise<void>;
}) {
  const [ate, setAte] = useState(hoje());
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="font-medium">{nomeDoNivel(p)}</span>
      <span>{p.unidadeRotulo}</span>
      <span className="text-apagado">{p.ate ? `de ${dataBr(p.desde)} a ${dataBr(p.ate)}` : `desde ${dataBr(p.desde)}`}</span>
      {p.podeEncerrar && (!p.ate || p.ate > hoje()) && !aberto && <Button type="button" size="xs" variant="discreto" className="ml-auto" disabled={desligado} onClick={() => { setAte(hoje()); aoAbrir(); }}>Encerrar</Button>}
      {p.ultimoGestorAte && <span className="basis-full text-pendencia">Último gestor de {p.unidadeRotulo}: o nível termina em {dataBr(p.ultimoGestorAte)}.</span>}
      {aberto && (
        <span className="flex basis-full flex-wrap items-end gap-2">
          <Campo id={`ate-${p.id}`} rotulo="Encerrar em">
            <Input id={`ate-${p.id}`} type="date" value={ate} onChange={(e) => setAte(e.target.value)} className="w-44" />
          </Campo>
          <Button type="button" size="sm" onClick={() => void aoEncerrar(ate)}>Confirmar encerramento</Button>
          <Button type="button" size="sm" variant="discreto" onClick={aoFechar}>Cancelar</Button>
        </span>
      )}
    </li>
  );
}

function DarPapel({ acesso, erros, aberto, desligado, aoAbrir, aoFechar, aoDar }: {
  acesso: AcessoDoMilitar;
  /** o erro de cada campo, quando a API recusa */
  erros: Record<string, string>;
  aberto: boolean;
  /** um "Encerrar" está aberto: o botão que abre este formulário fica desligado */
  desligado: boolean;
  aoAbrir: () => void;
  aoFechar: () => void;
  aoDar: (d: { papel: Papel | 'delegado'; unidadeId: string; desde: string; ate?: string }) => Promise<void>;
}) {
  // "delegado" (6.100): o gestor titular dá os poderes de gestor a um auxiliar, pela rota da delegação; as unidades são as de `unidadesParaDelegar`
  const [papel, setPapel] = useState<Papel | 'delegado'>(acesso.papeisQuePodeDar[0] ?? 'delegado');
  const [unidadeId, setUnidadeId] = useState('');
  // a árvore da corporação dá lugar às unidades que a pessoa pode dar (as de cima entram como passagem)
  const arvore = useQuery(consultaUnidadesDaBusca).data;
  const [desde, setDesde] = useState(hoje());
  const [ate, setAte] = useState('');
  // cada vez que o formulário abre, os campos voltam ao começo (o "Até" do anterior não pode ir junto sem a pessoa ver)
  const abrir = () => {
    setPapel(acesso.papeisQuePodeDar[0] ?? 'delegado');
    setUnidadeId('');
    setDesde(hoje());
    setAte('');
    aoAbrir();
  };
  if (!aberto) return <div><Button type="button" variant="secundario" size="sm" disabled={desligado} onClick={abrir}>Dar nível de acesso</Button></div>;
  // a escolha é pela árvore (6.45): a unidade que a pessoa não pode escolher fica de passagem (apagada), dando lugar às de baixo, e a sigla que se repete fica no lugar dela
  const delegando = papel === 'delegado';
  const unidades = delegando ? acesso.unidadesParaDelegar : acesso.unidadesParaPapel;
  // a unidade escolhida só vale se continua na lista
  const unidade = unidades.find((u) => u.id === unidadeId)?.id ?? unidades[0]?.id ?? '';
  return (
    <form
      className="grid gap-3 sm:grid-cols-[12rem_1fr_10rem_10rem]"
      onSubmit={(e) => { e.preventDefault(); void aoDar({ papel, unidadeId: unidade, desde, ...(ate ? { ate } : {}) }); }}
    >
      <Campo id="np-papel" rotulo="Nível de acesso">
        <Selecao id="np-papel" value={papel} onChange={(e) => setPapel(e.target.value as Papel | 'delegado')}>
          {acesso.papeisQuePodeDar.map((p) => <option key={p} value={p}>{nomeDoPapel(p)}</option>)}
          {acesso.podeDelegar && <option value="delegado">Gestor delegado</option>}
        </Selecao>
      </Campo>
      <Campo id="np-unidade" rotulo="Unidade" erro={erros.unidadeId}>
        <EscolherUnidade id="np-unidade" rotulo="Unidade" unidades={unidades} todas={[...(arvore ?? []), ...acesso.unidadesParaPapel, ...unidades]} valor={unidade} aoEscolher={setUnidadeId} />
      </Campo>
      <Campo id="np-desde" rotulo="A partir de" erro={erros.desde}>
        <Input id="np-desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
      </Campo>
      <Campo id="np-ate" rotulo="Até" opcional ajuda={delegando ? 'Sem data, vale até o fim do seu nível de gestor.' : undefined} erro={erros.ate}>
        <Input id="np-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
      </Campo>
      <div className="flex gap-2 sm:col-span-4">
        <Button type="submit" size="sm">Dar nível de acesso</Button>
        <Button type="button" size="sm" variant="discreto" onClick={aoFechar}>Cancelar</Button>
      </div>
    </form>
  );
}
