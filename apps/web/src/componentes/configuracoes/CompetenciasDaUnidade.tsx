import { useQuery, useQueryClient } from '@tanstack/react-query';
import { artigoDaSigla, ASSUNTOS, NOME_DO_ASSUNTO, type Assunto, type CompetenciaDaUnidade, type NoDaArvore, type TipoDeUnidadeComUso } from 'contratos';
import { useState, type FormEvent } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { alterarCompetencia, consultaCompetencias, criarCompetencia, excluirCompetencia } from '@/api/estrutura';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Campo } from '@/componentes/Campo';
import { EscolherUnidade } from '@/componentes/EscolherUnidade';
import { Espera } from '@/componentes/resposta/Espera';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import type { UnidadeDaArvore } from '@/lib/arvore-de-unidades';
import { hoje } from '@/lib/meses';

const dataBr = (d: string) => d.split('-').reverse().join('/');

type Item = { no: NoDaArvore; maeId: string | null };
const achatar = (no: NoDaArvore, maeId: string | null = null): Item[] => [{ no, maeId }, ...no.filhas.flatMap((f) => achatar(f, no.id))];

/**
 * A unidade assessorada de uma seção: a primeira unidade acima, na árvore à vista, cujo tipo aparece na lotação (a divisão fica de fora). Vazia se a árvore à vista não chega a uma;
 * nesse caso o servidor põe a dele ao criar.
 */
function assessoradaDe(no: NoDaArvore, itens: Item[], tipos: TipoDeUnidadeComUso[]): string {
  const porId = new Map(itens.map((i) => [i.no.id, i]));
  for (let atual = porId.get(no.id)?.maeId; atual; atual = porId.get(atual)?.maeId) {
    const acima = porId.get(atual)?.no;
    if (acima && (tipos.find((t) => t.codigo === acima.tipo.codigo)?.apareceNaLotacao ?? true)) return acima.id;
  }
  return '';
}

type Valores = { assunto: Assunto; unidade: string; incluiAbaixo: boolean; desde: string; ate: string };

/** Os campos da competência: o assunto (só ao criar), o alcance, a unidade fixa (escolhida na árvore) e as datas. */
function Campos({ v, mudar, criando, unidades, todas, campos, prefixo, foco = false }: {
  v: Valores; mudar: (p: Partial<Valores>) => void; criando: boolean; unidades: UnidadeDaArvore[]; todas: UnidadeDaArvore[]; campos: Record<string, string>; prefixo: string; foco?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {criando && (
        <Campo id={`${prefixo}-assunto`} rotulo="Assunto" erro={campos.assunto}>
          <Selecao id={`${prefixo}-assunto`} value={v.assunto} onChange={(e) => mudar({ assunto: e.target.value as Assunto })}>
            {ASSUNTOS.map((a) => <option key={a} value={a}>{NOME_DO_ASSUNTO[a]}</option>)}
          </Selecao>
        </Campo>
      )}
      <div className="sm:col-span-2">
        <Campo id={`${prefixo}-unidade`} rotulo="Alcance" erro={campos.alcanceUnidadeId}>
          <EscolherUnidade id={`${prefixo}-unidade`} rotulo="Alcance" unidades={unidades} todas={todas} valor={v.unidade} aoEscolher={(unidade) => mudar({ unidade })} textoVazio="Escolha a unidade" autoFocus={foco} />
        </Campo>
      </div>
      <div className="flex items-center gap-2 sm:col-span-2">
        <Checkbox id={`${prefixo}-abaixo`} checked={v.incluiAbaixo} onChange={(e) => mudar({ incluiAbaixo: e.target.checked })} />
        <Label htmlFor={`${prefixo}-abaixo`}>Inclui as unidades de baixo</Label>
      </div>
      <Campo id={`${prefixo}-desde`} rotulo="Desde" erro={campos.desde}>
        <Input id={`${prefixo}-desde`} type="date" value={v.desde} onChange={(e) => mudar({ desde: e.target.value })} />
      </Campo>
      <Campo id={`${prefixo}-ate`} rotulo="Até" opcional erro={campos.ate}>
        <Input id={`${prefixo}-ate`} type="date" value={v.ate} onChange={(e) => mudar({ ate: e.target.value })} />
      </Campo>
    </div>
  );
}

/** Uma competência na lista: o assunto, o alcance, as datas e a origem; a própria da unidade ganha "Editar" e "Encerrar" para quem muda. */
function Linha({ k, podeMudar, aoEditar, aoEncerrar, aoExcluir, ocupado }: { k: CompetenciaDaUnidade; podeMudar: boolean; aoEditar: () => void; aoEncerrar: () => void; aoExcluir: () => void; ocupado: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-medium">{NOME_DO_ASSUNTO[k.assunto]}</span>
      <span className="rounded border border-linha px-1.5 text-apoio text-apagado">{k.incluiAbaixo ? `${k.alcanceSigla} e as de baixo` : `só ${k.alcanceSigla}`}</span>
      <span className="text-apoio text-apagado">{k.propria ? 'desta unidade' : `vem ${artigoDaSigla(k.daUnidadeSigla)} ${k.daUnidadeSigla}`}</span>
      <span className="basis-full text-apoio text-apagado">
        {`Desde ${dataBr(k.desde)}`}{k.ate ? ` · Até ${dataBr(k.ate)}` : ''}
      </span>
      {podeMudar && k.propria && (
        <span className="ml-auto flex gap-1">
          <Button type="button" size="sm" variant="discreto" disabled={ocupado} onClick={aoEditar}>Editar</Button>
          {/* a que ainda não começou não se encerra (o fim cairia antes do início): só se exclui */}
          {!k.ate && k.desde > hoje() && <Button type="button" size="sm" variant="discreto" disabled={ocupado} onClick={aoExcluir}>Excluir</Button>}
          {!k.ate && k.desde <= hoje() && <Button type="button" size="sm" variant="discreto" disabled={ocupado} onClick={aoEncerrar}>Encerrar</Button>}
        </span>
      )}
    </div>
  );
}

/**
 * As competências de uma unidade (6.93, na Estrutura): o assunto de que ela cuida e sobre quem. A lista traz as próprias e as das unidades de baixo; todas somam.
 * Só o administrador e o gestor de uma unidade acima mudam; quem só lê vê a lista sem os botões. "Nova competência" já vem com a unidade assessorada no alcance.
 */
export function CompetenciasDaUnidade({ no, arvore, tipos, aoFechar }: { no: NoDaArvore; arvore: NoDaArvore; tipos: TipoDeUnidadeComUso[]; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const dados = useQuery(consultaCompetencias(no.id));
  const { salvando, travar } = useTrava();
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const [v, setV] = useState<Valores>({ assunto: 'peculio', unidade: '', incluiAbaixo: true, desde: hoje(), ate: '' });
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);

  const itens = achatar(arvore);
  const paraArvore = (i: Item): UnidadeDaArvore => ({ id: i.no.id, sigla: i.no.sigla, maeId: i.maeId, nome: i.no.nome, tipoNome: i.no.tipo.nome });
  const todas = itens.map(paraArvore);
  // só se aponta uma unidade que a pessoa edita (a API confere)
  const unidades = itens.filter((i) => i.no.podeEditar).map(paraArvore);
  const mudar = (p: Partial<Valores>) => setV((antes) => ({ ...antes, ...p }));
  const limpar = () => { setCampos({}); setErro(null); };
  const registrar = (e: unknown) => {
    const doCampo = camposDe(e);
    setCampos(doCampo);
    setErro(Object.keys(doCampo).length ? null : mensagemDe(e));
  };
  const atualizar = () => void queryClient.invalidateQueries({ queryKey: ['estrutura', 'competencias'] });

  const abrirNova = () => {
    limpar();
    setEditando(null);
    setV({ assunto: 'peculio', unidade: assessoradaDe(no, itens, tipos), incluiAbaixo: true, desde: hoje(), ate: '' });
    setCriando(true);
  };
  const abrirEdicao = (k: CompetenciaDaUnidade) => {
    limpar();
    setCriando(false);
    setV({ assunto: k.assunto, unidade: k.alcanceUnidadeId, incluiAbaixo: k.incluiAbaixo, desde: k.desde, ate: k.ate ?? '' });
    setEditando(k.id);
  };

  const criar = travar(async () => {
    limpar();
    try {
      await criarCompetencia(no.id, {
        assunto: v.assunto,
        ...(v.unidade ? { alcanceUnidadeId: v.unidade } : {}),
        incluiAbaixo: v.incluiAbaixo,
        desde: v.desde,
        ...(v.ate ? { ate: v.ate } : {}),
      });
      atualizar();
      setCriando(false);
    } catch (e) {
      registrar(e);
    }
  });
  const salvar = (k: CompetenciaDaUnidade) => travar(async () => {
    limpar();
    try {
      await alterarCompetencia(k.id, { alcanceUnidadeId: v.unidade, incluiAbaixo: v.incluiAbaixo, desde: v.desde, ate: v.ate || null });
      atualizar();
      setEditando(null);
    } catch (e) {
      registrar(e);
    }
  });
  const encerrar = (k: CompetenciaDaUnidade) => travar(async () => {
    limpar();
    try {
      await alterarCompetencia(k.id, { ate: hoje() });
      atualizar();
    } catch (e) {
      registrar(e);
    }
  });

  const excluir = (k: CompetenciaDaUnidade) => travar(async () => {
    limpar();
    try {
      await excluirCompetencia(k.id);
      atualizar();
    } catch (e) {
      registrar(e);
    }
  });

  const lista = dados.data;
  const podeMudar = lista?.podeMudar ?? false;
  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Competências de {no.sigla}</DialogTitle>
          <DialogDescription>O que esta unidade cuida e sobre quem. Vale para quem tem nível de acesso nesta unidade ou numa acima dela, além do que o nível já dá.</DialogDescription>
        </DialogHeader>
        {dados.isPending && <Espera />}
        {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
        {lista && lista.competencias.length === 0 && <p className="text-corpo text-apagado">Esta unidade não tem competência própria nem das unidades de baixo.</p>}
        {lista && lista.competencias.length > 0 && (
          <ul aria-label="Competências" className="divide-y divide-linha rounded-md border border-linha">
            {lista.competencias.map((k) => (
              <li key={k.id} className="px-3 py-2.5">
                <Linha k={k} podeMudar={podeMudar} ocupado={salvando} aoEditar={() => abrirEdicao(k)} aoEncerrar={() => void encerrar(k)()} aoExcluir={() => void excluir(k)()} />
                {editando === k.id && (
                  <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void salvar(k)(); }} className="mt-3 grid gap-3 border-t border-linha pt-3">
                    <Campos v={v} mudar={mudar} criando={false} foco unidades={unidades} todas={todas} campos={campos} prefixo={`k-${k.id}`} />
                    {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
                    <div className="flex justify-end gap-2">
                      <Button type="button" size="sm" variant="discreto" onClick={() => setEditando(null)}>Cancelar</Button>
                      <Button type="submit" size="sm" disabled={salvando}>Salvar</Button>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {erro && editando === null && !criando && <p role="alert" className="text-sm text-alerta">{erro}</p>}
        {criando && (
          <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void criar(); }} className="grid gap-3 rounded-md border border-linha bg-fundo/60 p-3">
            <Campos v={v} mudar={mudar} criando unidades={unidades} todas={todas} campos={campos} prefixo="nova" />
            {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="discreto" onClick={() => setCriando(false)}>Cancelar</Button>
              <Button type="submit" disabled={salvando}>Criar competência</Button>
            </div>
          </form>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          {podeMudar && !criando ? <Button type="button" variant="secundario" onClick={abrirNova}>Nova competência</Button> : <span />}
          <Button type="button" variant="discreto" onClick={aoFechar}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
