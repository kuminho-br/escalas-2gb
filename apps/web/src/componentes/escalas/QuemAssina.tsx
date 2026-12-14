import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaDaBusca } from '@/api/consulta';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';

/** O militar que assina o PDF da escala do mês: o que o cadastro guarda (a ficha dá o resto na hora de gerar). */
export type Assinante = { militarId: string; posto: string; nomeGuerra: string };

const MSG_CURTA = 'Digite pelo menos 3 letras.';
const MSG_HA_MAIS = 'Há mais militares. Refine a busca.';

/**
 * "Quem assina a escala" (6.161.1, provisório até o QOD): o militar, pela mesma busca da Consulta (qualquer militar da corporação, por nome ou matrícula; o oficial que assina pode ser
 * de uma unidade de cima), e a função dele, digitada. Os dois saem no PDF da escala do mês, abaixo da linha da assinatura, e vão no mesmo salvar do formulário. A busca espera a pessoa
 * parar de digitar (a Consulta limita as buscas por minuto) e o Enter nela não salva o formulário.
 */
export function QuemAssina({ assinante, funcao, aoEscolher, aoMudarFuncao }: { assinante: Assinante | null; funcao: string; aoEscolher: (a: Assinante | null) => void; aoMudarFuncao: (f: string) => void }) {
  const [texto, setTexto] = useState('');
  const [buscado, setBuscado] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setBuscado(texto.trim().length >= 3 ? texto.trim() : ''), 350);
    return () => clearTimeout(t);
  }, [texto]);
  const busca = useQuery({ ...consultaDaBusca(buscado, ''), enabled: buscado.length >= 3 });
  const curto = texto.trim().length > 0 && texto.trim().length < 3;
  const nome = assinante ? `${assinante.posto} ${assinante.nomeGuerra}` : '';

  return (
    <div role="group" aria-labelledby="es-assina-titulo" className="grid gap-3 border-t border-linha pt-3 sm:col-span-2 sm:grid-cols-2">
      <p id="es-assina-titulo" className="font-medium sm:col-span-2">Quem assina a escala</p>
      <div className="grid content-start gap-1.5">
        {assinante ? (
          <>
            <span className="text-corpo font-medium">Militar</span>
            <div className="flex h-(--altura-controle) items-center justify-between gap-2 rounded-controle border border-encaixe bg-superficie pr-1 pl-3">
              <span className="truncate font-cond font-semibold">{nome}</span>
              <Button type="button" variant="discreto" size="sm" aria-label={`Tirar ${nome}`} onClick={() => aoEscolher(null)}>
                <X aria-hidden />
                Tirar
              </Button>
            </div>
          </>
        ) : (
          <>
            <Label htmlFor="es-assinante">Militar</Label>
            <Input
              id="es-assinante"
              value={texto}
              onChange={(ev) => setTexto(ev.target.value)}
              onKeyDown={(ev) => ev.key === 'Enter' && ev.preventDefault()}
              placeholder="Buscar por nome ou matrícula"
              autoComplete="off"
            />
            {curto && <p className="text-apoio text-apagado">{MSG_CURTA}</p>}
            {buscado && busca.isPending && <p className="text-apoio text-apagado">Buscando…</p>}
            {buscado && busca.error && <p role="alert" className="text-apoio text-alerta">{mensagemDe(busca.error)}</p>}
            {buscado && busca.data && busca.data.militares.length === 0 && <p className="text-apoio text-apagado">Nenhum militar encontrado. Confira o nome ou a matrícula.</p>}
            {buscado && busca.data && busca.data.militares.length > 0 && (
              <>
                {busca.data.haMais && <p role="status" className="text-apoio text-pendencia">{MSG_HA_MAIS}</p>}
                <ul aria-label="Resultado da busca" className="max-h-56 divide-y divide-linha overflow-y-auto rounded-controle border border-linha bg-superficie">
                  {busca.data.militares.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => {
                          aoEscolher({ militarId: m.id, posto: m.postoGrad, nomeGuerra: m.nomeGuerra });
                          setTexto('');
                        }}
                        className="grid w-full gap-0.5 px-3 py-2 text-left hover:bg-passa focus-visible:bg-passa"
                      >
                        <span className="font-cond font-semibold">{m.postoGrad} {m.nomeGuerra}</span>
                        <span className="text-apoio text-apagado">{m.matricula} · {m.lotacao ? m.lotacao : 'sem lotação hoje'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
      <div className="grid content-start gap-1.5">
        <Label htmlFor="es-assinante-funcao">Função</Label>
        <Input id="es-assinante-funcao" value={funcao} onChange={(ev) => aoMudarFuncao(ev.target.value)} maxLength={80} placeholder="Comandante da 1ª SB" />
      </div>
      <p className="text-apoio text-apagado sm:col-span-2">Sai no PDF da escala, abaixo da linha da assinatura.</p>
    </div>
  );
}
