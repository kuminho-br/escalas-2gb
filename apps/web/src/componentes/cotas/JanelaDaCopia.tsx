import { useQuery, useQueryClient } from '@tanstack/react-query';
import { mesPorExtenso, nomeDoMes, type ItemDaCopiaDeCotas, type ResultadoDaCopiaDeCotas } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { atualizarCotas, consultaCopiaDeCotas, copiarCotas } from '@/api/cotas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { corLegivel } from '@/lib/cores';
import { cn } from '@/lib/utils';

/** O que se escolheu numa linha: se a cota entra e a quantidade, como está escrita no campo. */
type Escolha = { vai: boolean; quantidade: string };

/** A quantidade do campo vale? Inteiro de 0 a 10000 (o zero vale: a cota fica só com a sobra). */
const quantidadeValida = (texto: string) => /^\d{1,5}$/.test(texto) && Number(texto) <= 10000;

/**
 * "Copiar cotas de <mês>" (6.297, item 264 da 6.296): a janela que mostra antes o que a cópia vai fazer. Uma linha por cota do mês de origem: a que entra tem a quantidade, que se pode mudar (zero
 * vale), e uma caixa para tirar a cota da cópia; a de serviço desativado e a que o destino já tem aparecem apagadas, com o motivo, e não entram. "Copiar N cotas" manda só o que ficou (`itens`).
 * A leitura é nova a cada abertura. `aoConcluir` recebe o resultado e quantas de serviço desativado ficaram de fora, para a tela dizer.
 */
export function JanelaDaCopia({ unidadeId, de, para, aoFechar, aoConcluir }: { unidadeId: string; de: string; para: string; aoFechar: () => void; aoConcluir: (r: ResultadoDaCopiaDeCotas, desativadas: number) => void }) {
  const queryClient = useQueryClient();
  const leitura = useQuery(consultaCopiaDeCotas(unidadeId, de, para));
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>({});
  const [erro, setErro] = useState<string | null>(null);
  const { salvando, travar } = useTrava();

  const linhas = leitura.data ?? [];
  const escolha = (i: ItemDaCopiaDeCotas): Escolha => escolhas[i.servicoId] ?? { vai: true, quantidade: String(i.quantidade) };
  const mudar = (i: ItemDaCopiaDeCotas, parte: Partial<Escolha>) => {
    setErro(null);
    setEscolhas((atual) => ({ ...atual, [i.servicoId]: { ...escolha(i), ...parte } }));
  };
  const entram = linhas.filter((i) => i.situacao === 'entra');
  const marcadas = entram.filter((i) => escolha(i).vai);
  const valido = marcadas.length > 0 && marcadas.every((i) => quantidadeValida(escolha(i).quantidade));
  const desativadas = linhas.filter((i) => i.situacao === 'desativado').length;

  const copiar = travar(async () => {
    setErro(null);
    try {
      const resultado = await copiarCotas(unidadeId, de, para, marcadas.map((i) => ({ servicoId: i.servicoId, quantidade: Number(escolha(i).quantidade) })));
      atualizarCotas(queryClient);
      aoConcluir(resultado, desativadas);
    } catch (err) {
      setErro(mensagemDe(err));
    }
  });

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !salvando && aoFechar()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{`Copiar cotas de ${nomeDoMes(de)} para ${nomeDoMes(para)}`}</DialogTitle>
          <DialogDescription>{`Confira as quantidades de ${nomeDoMes(para)}. Desmarque o que não deve entrar. Zero também vale: a cota fica só com a sobra.`}</DialogDescription>
        </DialogHeader>
        {leitura.isPending && <Espera />}
        {leitura.error && <p role="alert" className="text-corpo text-alerta">{mensagemDe(leitura.error)}</p>}
        {leitura.data && linhas.length === 0 && <p className="py-4 text-center text-corpo text-apagado">{`${mesPorExtenso(de)} não tem cotas, ou todas já estão em ${mesPorExtenso(para)}.`}</p>}
        {linhas.length > 0 && (
          <ul className="grid max-h-[50dvh] gap-0 overflow-y-auto rounded-controle border border-linha">
            {linhas.map((i) => (
              <Linha key={i.servicoId} item={i} escolha={escolha(i)} para={para} aoMudar={(parte) => mudar(i, parte)} />
            ))}
          </ul>
        )}
        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
        <DialogFooter>
          <Button type="button" variant="discreto" onClick={aoFechar} disabled={salvando}>Cancelar</Button>
          <Button type="button" disabled={!valido || salvando} onClick={() => void copiar()}>
            {marcadas.length === 0 ? 'Nada para copiar' : `Copiar ${marcadas.length} ${marcadas.length === 1 ? 'cota' : 'cotas'}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Linha({ item, escolha, para, aoMudar }: { item: ItemDaCopiaDeCotas; escolha: Escolha; para: string; aoMudar: (parte: Partial<Escolha>) => void }) {
  const entra = item.situacao === 'entra';
  const motivo =
    item.situacao === 'desativado' ? 'Serviço desativado: reative em Turnos para copiar.' : item.situacao === 'ja_existe' ? `já existe em ${mesPorExtenso(para)}` : `prioridade ${item.prioridade}`;
  return (
    <li className={cn('grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-linha px-3 py-2.5 last:border-b-0', !entra && 'bg-passa text-apagado', entra && !escolha.vai && 'text-apagado')}>
      {entra ? <Checkbox aria-label={`Copiar a cota de ${item.servico}`} checked={escolha.vai} onChange={(e) => aoMudar({ vai: e.target.checked })} /> : <span aria-hidden />}
      <span className="grid min-w-0 gap-0.5">
        <span className="flex items-center gap-2 font-medium">
          <span aria-hidden className="size-3 shrink-0 rounded-xs" style={{ backgroundColor: corLegivel(item.cor).fundo }} />
          <span className={cn('truncate', entra && !escolha.vai && 'line-through')}>{item.servico}</span>
        </span>
        <small className="text-xs text-apagado">{motivo}</small>
      </span>
      {entra ? (
        <Input
          type="number"
          min={0}
          max={10000}
          step={1}
          className="w-20 text-right"
          aria-label={`Quantidade de ${item.servico} em ${mesPorExtenso(para)}`}
          aria-invalid={escolha.vai && !quantidadeValida(escolha.quantidade) ? true : undefined}
          disabled={!escolha.vai}
          value={escolha.quantidade}
          onChange={(e) => aoMudar({ quantidade: e.target.value })}
        />
      ) : (
        <span className="text-corpo tabular-nums">{item.quantidade}</span>
      )}
    </li>
  );
}
