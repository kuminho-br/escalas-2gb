import { CAMPOS_DA_EXPORTACAO_DAS_COTAS, mesPorExtenso, type Cota, type CotasDaUnidadeAbaixo, type FormaDaExportacaoDasCotas, type GrupoDaExportacaoDasCotas, type PedidoDeExportacaoDasCotas } from 'contratos';
import { ChevronRight, FileSpreadsheet } from 'lucide-react';
import { useId, useState } from 'react';
import { baixarArquivo, mensagemDe } from '@/api/cliente';
import { QuadradoDaCor } from '@/componentes/QuadradoDaCor';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Radio } from '@/componentes/ui/radio';
import { cn } from '@/lib/utils';

const GRUPOS: { grupo: GrupoDaExportacaoDasCotas; titulo: string }[] = [
  { grupo: 'militar', titulo: 'Militar' },
  { grupo: 'servico', titulo: 'Serviço' },
  { grupo: 'turno', titulo: 'Turno' },
  { grupo: 'dia', titulo: 'Dia' },
  { grupo: 'soma', titulo: 'Soma' },
];
/** Os grupos que cabem em cada forma: na linha por militar em cada cota a data e o turno variam, então saem as somas; na linha por serviço, as somas não existem; na linha por militar em cada dia o turno varia e as somas são do mês, então saem a data e as cotas do dia. */
const DA_FORMA: Record<FormaDaExportacaoDasCotas, ReadonlySet<GrupoDaExportacaoDasCotas>> = {
  servico: new Set(['militar', 'servico', 'turno', 'dia']),
  militar: new Set(['militar', 'servico', 'soma']),
  dia: new Set(['militar', 'servico', 'dia']),
};
const NOTA_DA_FORMA: Record<FormaDaExportacaoDasCotas, string> = {
  militar: 'Na linha por militar em cada cota, a data e o turno variam: saem o total de cotas e o número de serviços.',
  servico: 'O total de cotas e o número de serviços só saem na linha por militar em cada cota.',
  dia: 'Na linha por militar em cada dia, o turno varia e as somas são do mês: saem a data e as cotas do dia.',
};
const FORMAS: readonly (readonly [FormaDaExportacaoDasCotas, string])[] = [['servico', 'Uma linha por serviço prestado'], ['militar', 'Uma linha por militar em cada cota'], ['dia', 'Uma linha por militar em cada dia']];
const INICIAIS = CAMPOS_DA_EXPORTACAO_DAS_COTAS.filter((c) => c.padrao).map((c) => c.rotulo);

/**
 * "Exportar" (6.179), na tela Cotas: baixa uma planilha .xlsx com os serviços prestados nas cotas do mês, para montar os relatórios de pagamento do PJES e das diárias. A janela segue a da
 * exportação do Pecúlio (6.54): a forma da linha, as cotas e os campos, estes em grupos que abrem e fecham. Sem cota no mês (nem nas unidades de baixo, 6.202), fica desligado. Quem só consulta também exporta.
 */
export function ExportarCotas({ unidadeId, mes, cotas, abaixo = [], soIcone = false }: { unidadeId: string; mes: string; cotas: Cota[] | undefined; abaixo?: CotasDaUnidadeAbaixo[]; /** o botão só com o ícone (a tela estreita, 6.297), com o nome para o leitor de tela */ soIcone?: boolean }) {
  const [aberta, setAberta] = useState(false);
  const semCotas = !cotas || (cotas.length === 0 && abaixo.length === 0);
  return (
    <>
      <Button type="button" variant="secundario" size={soIcone ? 'icon' : undefined} aria-label={soIcone ? 'Exportar planilha' : undefined} disabled={semCotas} title={cotas && semCotas ? 'Não há cotas neste mês.' : soIcone ? 'Exportar planilha' : undefined} onClick={() => setAberta(true)}>
        <FileSpreadsheet aria-hidden />
        {!soIcone && 'Exportar'}
      </Button>
      {aberta && cotas && !semCotas && <Janela unidadeId={unidadeId} mes={mes} cotas={cotas} abaixo={abaixo} aoFechar={() => setAberta(false)} />}
    </>
  );
}

function Janela({ unidadeId, mes, cotas, abaixo, aoFechar }: { unidadeId: string; mes: string; cotas: Cota[]; abaixo: CotasDaUnidadeAbaixo[]; aoFechar: () => void }) {
  const [forma, setForma] = useState<FormaDaExportacaoDasCotas>('servico');
  // as cotas por unidade: a própria (sem chave) e as de baixo; a marca é por unidade e serviço, que se repete entre as unidades
  const chave = (u: string, servicoId: string) => `${u}|${servicoId}`;
  const [escolhidas, setEscolhidas] = useState<Set<string>>(new Set([...cotas.map((c) => chave('', c.servicoId)), ...abaixo.flatMap((u) => u.cotas.map((c) => chave(u.unidadeId, c.servicoId)))]));
  // as marcas dos campos ficam guardadas mesmo nos grupos que a forma desliga: voltar à forma de antes as devolve
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set(INICIAIS));
  const [abertos, setAbertos] = useState<Set<GrupoDaExportacaoDasCotas>>(new Set());
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const idDosGrupos = useId();
  const alternar = <T,>(estado: Set<T>, definir: (s: Set<T>) => void, x: T) => {
    const n = new Set(estado);
    if (n.has(x)) n.delete(x);
    else n.add(x);
    definir(n);
  };

  // a planilha por dia não serve sem a data: ao escolher a forma, a DATA entra nas marcas (sem desmarcar nada)
  const escolherForma = (valor: FormaDaExportacaoDasCotas) => {
    setForma(valor);
    if (valor === 'dia' && !marcadas.has('DATA')) setMarcadas(new Set([...marcadas, 'DATA']));
  };

  const marcadasDe = (u: string, lista: Cota[]) => lista.filter((c) => escolhidas.has(chave(u, c.servicoId))).map((c) => c.servicoId);
  const servicoIds = marcadasDe('', cotas);
  const deBaixo = abaixo.map((u) => ({ unidadeId: u.unidadeId, servicoIds: marcadasDe(u.unidadeId, u.cotas) })).filter((u) => u.servicoIds.length > 0);
  const nada = servicoIds.length === 0 && deBaixo.length === 0;
  const colunas = CAMPOS_DA_EXPORTACAO_DAS_COTAS.filter((c) => marcadas.has(c.rotulo) && DA_FORMA[forma].has(c.grupo)).map((c) => c.rotulo);
  const baixar = async () => {
    setOcupado(true);
    setErro(null);
    const pedido: PedidoDeExportacaoDasCotas = { mes, forma, servicoIds, colunas, ...(deBaixo.length ? { abaixo: deBaixo } : {}) };
    try {
      await baixarArquivo(`/api/unidades/${unidadeId}/cotas/exportar`, pedido, `cotas-${mes}.xlsx`);
      aoFechar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Dialog open onOpenChange={(a) => { if (!a && !ocupado) aoFechar(); }}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{`Exportar as cotas de ${mesPorExtenso(mes)}`}</DialogTitle>
          <DialogDescription>A planilha traz os serviços prestados nas cotas do mês, para montar os relatórios de pagamento do PJES e das diárias.</DialogDescription>
        </DialogHeader>

        <fieldset className="grid gap-2">
          <legend className="mb-1 font-cond text-base font-semibold">Forma da linha</legend>
          {FORMAS.map(([valor, rotulo]) => (
            <label key={valor} className="flex items-center gap-2 text-corpo">
              <Radio name="exportar-cotas-forma" checked={forma === valor} onChange={() => escolherForma(valor)} />
              {rotulo}
            </label>
          ))}
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-1 font-cond text-base font-semibold">Cotas do mês</legend>
          {cotas.length > 0 && <CotasParaMarcar cotas={cotas} marcada={(c) => escolhidas.has(chave('', c.servicoId))} alternar={(c) => alternar(escolhidas, setEscolhidas, chave('', c.servicoId))} />}
          {abaixo.map((u) => (
            <div key={u.unidadeId} role="group" aria-label={`Cotas de ${u.sigla}`} className="mt-1 grid gap-2 border-t border-linha pt-2">
              <span aria-hidden className="font-cond text-corpo font-semibold">{u.sigla}</span>
              <CotasParaMarcar cotas={u.cotas} marcada={(c) => escolhidas.has(chave(u.unidadeId, c.servicoId))} alternar={(c) => alternar(escolhidas, setEscolhidas, chave(u.unidadeId, c.servicoId))} />
            </div>
          ))}
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-1 font-cond text-base font-semibold">Campos</legend>
          <div className="grid gap-2">
            {GRUPOS.map(({ grupo, titulo }) => {
              const campos = CAMPOS_DA_EXPORTACAO_DAS_COTAS.filter((c) => c.grupo === grupo);
              const liga = DA_FORMA[forma].has(grupo);
              const aberto = abertos.has(grupo);
              const id = `${idDosGrupos}-${grupo}`;
              return (
                <div key={grupo} className="rounded-controle border border-linha">
                  <button type="button" aria-expanded={aberto} aria-controls={aberto ? id : undefined} onClick={() => alternar(abertos, setAbertos, grupo)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
                    <ChevronRight aria-hidden className={cn('size-4 shrink-0 transition-transform', aberto && 'rotate-90')} />
                    <span className={cn('font-cond text-corpo font-semibold', !liga && 'text-apagado')}>{titulo}</span>{' '}
                    <span className="text-apoio text-apagado">{liga ? `(${campos.filter((c) => marcadas.has(c.rotulo)).length} de ${campos.length})` : '(desligado)'}</span>
                  </button>
                  {aberto && (
                    <div id={id} className="grid max-h-64 gap-x-4 gap-y-2 overflow-y-auto border-t border-linha p-3 sm:grid-cols-2">
                      {campos.map((c) => (
                        <label key={c.rotulo} className={cn('flex items-center gap-2 text-corpo', !liga && 'text-apagado')}>
                          <Checkbox checked={marcadas.has(c.rotulo)} disabled={!liga} onChange={() => alternar(marcadas, setMarcadas, c.rotulo)} />
                          {c.rotulo}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-apoio text-apagado">{NOTA_DA_FORMA[forma]}</p>
          <p className="text-apoio text-apagado">Os campos do militar que você não vê na ficha dele saem vazios.</p>
        </fieldset>

        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
        <DialogFooter>
          <Button type="button" variant="secundario" onClick={aoFechar} disabled={ocupado}>Cancelar</Button>
          <Button type="button" disabled={ocupado || nada || colunas.length === 0} onClick={() => void baixar()}>
            {ocupado ? 'Baixando…' : 'Baixar planilha'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** As cotas de uma unidade, cada uma com a sua marca. */
function CotasParaMarcar({ cotas, marcada, alternar }: { cotas: Cota[]; marcada: (c: Cota) => boolean; alternar: (c: Cota) => void }) {
  return (
    <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
      {cotas.map((c) => (
        <label key={c.servicoId} className="flex min-w-0 items-center gap-2 text-corpo">
          <Checkbox checked={marcada(c)} onChange={() => alternar(c)} />
          <QuadradoDaCor cor={c.cor} ajustada className="size-2.5" />
          <span className="min-w-0 truncate">{c.servico}</span>
          <span className="shrink-0 text-apoio text-apagado">{c.distribuidas} distribuídas</span>
        </label>
      ))}
    </div>
  );
}
