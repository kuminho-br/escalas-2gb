import { useQuery, useQueryClient } from '@tanstack/react-query';
import { nomeDoMes, type EscalaDoMes, type PreviaDoZerar } from 'contratos';
import { useState } from 'react';
import { AlertDialog } from 'radix-ui';
import { mensagemDe } from '@/api/cliente';
import { consultaPreviaDoZerar, zerarEscala } from '@/api/escala-do-mes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Espera } from '@/componentes/resposta/Espera';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { listaComE } from '@/lib/escala';

/** O id da linha do motivo (abaixo da barra) que o botão desligado aponta com `aria-describedby`. */
export const ID_DO_MOTIVO_DO_ZERAR = 'motivo-do-zerar';

/** `preEscala.zerar` desligado: o motivo que a tela escreve numa linha abaixo da barra (nulo com o botão ligado). */
export const motivoDoZerar = (preEscala: EscalaDoMes['preEscala']): string | null => (preEscala && !preEscala.zerar.pode ? preEscala.zerar.motivo : null);

const saem = (n: number) => (n === 1 ? '1 serviço gerado pela pré-escala sai, inclusive se já estiver numa função.' : `${n} serviços gerados pela pré-escala saem, inclusive os que já estão numa função.`);
const remocoes = (n: number) => (n === 0 ? '' : n === 1 ? ' A remoção do mês é esquecida: na próxima pré-escala, quem foi removido volta.' : ` As ${n} remoções do mês são esquecidas: na próxima pré-escala, quem foi removido volta.`);

/** "Ficam os 9 serviços lançados à mão: 4 de PJES, 3 diárias e 2 trocas." As partes de zero não entram; sem nada que fique, não há frase. */
function ficam(f: PreviaDoZerar['ficam']): string | null {
  if (f.total === 0) return null;
  const partes = [f.pjes > 0 && `${f.pjes} de PJES`, f.diarias > 0 && (f.diarias === 1 ? '1 diária' : `${f.diarias} diárias`), f.trocas > 0 && (f.trocas === 1 ? '1 troca' : `${f.trocas} trocas`)].filter((p): p is string => Boolean(p));
  return `${f.total === 1 ? 'Fica 1 serviço lançado' : `Ficam os ${f.total} serviços lançados`} à mão${partes.length > 0 ? `: ${listaComE(partes)}` : ''}.`;
}

/**
 * "Zerar escala" (6.182, RN-144): recomeça o mês antes de ele começar. O botão tem o contorno vermelho (apaga) e fica desligado quando a API diz que não dá (o motivo vai
 * numa linha abaixo da barra, ligada ao botão); ligado, abre a confirmação, que diz quantos serviços saem, as remoções esquecidas e o que fica (PJES, diárias e trocas).
 */
export function ZerarEscala({ escalaId, unidadeId, mes, preEscala }: { escalaId: string; unidadeId: string; mes: string; preEscala: EscalaDoMes['preEscala'] }) {
  const [aberta, setAberta] = useState(false);
  const motivo = motivoDoZerar(preEscala);
  return (
    <>
      <Button type="button" variant="perigoso" disabled={!preEscala || Boolean(motivo)} aria-describedby={motivo ? ID_DO_MOTIVO_DO_ZERAR : undefined} onClick={() => setAberta(true)}>Zerar escala</Button>
      {aberta && <Confirmacao escalaId={escalaId} unidadeId={unidadeId} mes={mes} aoFechar={() => setAberta(false)} />}
    </>
  );
}

function Confirmacao({ escalaId, unidadeId, mes, aoFechar }: { escalaId: string; unidadeId: string; mes: string; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const { salvando, travar } = useTrava();
  const [erro, setErro] = useState<string | null>(null);
  const previa = useQuery(consultaPreviaDoZerar(escalaId, unidadeId, mes));
  const p = previa.data;
  const mesPorNome = nomeDoMes(mes);
  const quadro = p ? ficam(p.ficam) : null;

  const zerar = travar(async () => {
    setErro(null);
    try {
      const n = await zerarEscala(queryClient, escalaId, unidadeId, mes);
      avisar({ texto: `Escala de ${mesPorNome} zerada: ${n === 1 ? '1 serviço saiu' : `${n} serviços saíram`}.` });
      aoFechar();
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });

  return (
    <AlertDialog.Root open onOpenChange={(v) => !v && !salvando && aoFechar()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <AlertDialog.Content className="fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg outline-none sm:max-w-md">
          <AlertDialog.Title className="text-lg leading-none font-semibold">Zerar a escala de {mesPorNome}?</AlertDialog.Title>
          <AlertDialog.Description asChild>
            <div className="grid gap-3 text-corpo">
              {previa.isPending && <Espera />}
              {previa.error && <p role="alert" className="text-alerta">{mensagemDe(previa.error)}</p>}
              {p && !p.pode && <p>{p.motivo}</p>}
              {p?.pode && <p>{saem(p.saem)}{remocoes(p.remocoes)}</p>}
              {p?.pode && quadro && <p className="rounded-controle bg-passa px-3 py-2.5 text-apoio leading-[18px]">{quadro}</p>}
              {p?.pode && p.expedienteFica && <p className="text-apoio leading-[18px]">O expediente fica, porque outra escala da unidade também o gera.</p>}
            </div>
          </AlertDialog.Description>
          {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button type="button" variant="secundario" disabled={salvando}>Cancelar</Button>
            </AlertDialog.Cancel>
            <Button type="button" variant="perigoso-cheio" disabled={!p?.pode || salvando} onClick={() => void zerar()}>Zerar escala</Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
