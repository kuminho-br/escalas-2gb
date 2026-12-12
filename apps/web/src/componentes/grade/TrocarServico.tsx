import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Candidato, EscaladoNoDia, VagaDoTurno } from 'contratos';
import { useState } from 'react';
import { ErroApi, foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaTrocas, trocar } from '@/api/escala-do-mes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';
import { frasesDeFora, listaComE } from '@/lib/escala';
import { Espera } from '@/componentes/resposta/Espera';

type Escolha =
  | { tipo: 'livre'; livre: Candidato; turnoId: string; semVoluntariado: boolean }
  | { tipo: 'escalado'; escalado: EscaladoNoDia; alocacaoId: string; onde: string; permuta: boolean }
  | { tipo: 'vaga'; vaga: VagaDoTurno };

/** As abas do "Trocar": por outro militar (o que já existia) ou por outra função, do mesmo militar, no mesmo turno (6.74). */
type Aba = 'militar' | 'funcao';

/**
 * "Trocar" um serviço: "Por outro militar" (um militar livre, da unidade ou externo, ou de lugar com quem já está escalado no dia: o diálogo mostra onde ele está antes de confirmar;
 * entre dois serviços ordinários o botão diz "Trocar os serviços": a troca do painel do dia não é permuta, 6.109) ou "Por outra função" (o mesmo militar vai para outra vaga livre do mesmo turno, 6.74). A recusa fica no diálogo.
 */
export function TrocarServico({ alocacaoId, nomeAtual, acumulaCom, aoFechar }: { alocacaoId: string; nomeAtual: string; acumulaCom: string[]; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const opcoes = useQuery(consultaTrocas(alocacaoId));
  const [turnoDe, setTurnoDe] = useState<Record<string, string>>({});
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [aba, setAba] = useState<Aba>('militar');
  // 6.174: a chave de voluntariado abre marcada; só existe quando algum serviço do turno considera o voluntariado
  const [soVoluntarios, setSoVoluntarios] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  // quem impede a troca, segundo a API (6.70): a lista volta com o texto e a linha dele marcada
  const [impede, setImpede] = useState<string | null>(null);
  const { salvando, travar } = useTrava();

  const confirmar = travar(async () => {
    if (!escolha) return;
    setErro(null);
    setImpede(null);
    try {
      await trocar(
        queryClient,
        alocacaoId,
        escolha.tipo === 'livre' ? { militarId: escolha.livre.militarId, turnoId: escolha.turnoId } : escolha.tipo === 'vaga' ? { paraVaga: { guarnicaoId: escolha.vaga.guarnicaoId, funcaoId: escolha.vaga.funcaoId } } : { comAlocacaoId: escolha.alocacaoId },
      );
      aoFechar();
    } catch (e) {
      setErro(foiCancelado(e) ? null : mensagemDe(e));
      // a recusa que diz quem impede volta à lista: o texto no alto e o contorno na linha desse militar
      if (e instanceof ErroApi && e.militarId) {
        setImpede(e.militarId);
        setEscolha(null);
      }
    }
  });

  const considera = opcoes.data?.livres.consideraVoluntariado === true;
  // a chave: marcada, só quem marcou o horário (sem `voluntario: false`); desmarcada, só quem não marcou (o escalante pode escalar mesmo assim). Sem a chave, todos aparecem
  const passaNaChave = (c: Candidato) => !considera || (soVoluntarios ? c.voluntario !== false : c.voluntario === false);
  const livres = (opcoes.data?.livres.aptos ?? []).filter(passaNaChave);
  const daUnidade = livres.filter((c) => !c.externo);
  const externos = livres.filter((c) => c.externo);
  const fora = opcoes.data?.livres.fora ?? [];
  const linhaDoLivre = (c: Candidato) => {
    const semVol = c.voluntario === false;
    const turnoId = turnoDe[c.militarId] ?? c.servicos[0]!.turnoId;
    return (
      <li key={c.militarId} className="flex items-center gap-2">
        <button
          type="button"
          data-impede={impede === c.militarId ? '' : undefined}
          onClick={() => { setErro(null); setEscolha({ tipo: 'livre', livre: c, turnoId, semVoluntariado: semVol }); }}
          className={`flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 rounded-md border px-3 py-2 text-left hover:bg-accent ${impede === c.militarId ? 'border-alerta ring-2 ring-alerta' : 'border-linha'}`}
        >
          <span className="text-xs text-apagado">{c.posto}</span>
          <span className="font-cond text-base font-semibold">{c.nomeGuerra}</span>
          <span className="text-xs text-apagado">{c.equipe ?? 'ADM'}</span>
        </button>
        {c.servicos.length > 1 && (
          <Selecao aria-label={`Serviço de ${c.nomeGuerra}`} value={turnoId} onChange={(e) => setTurnoDe({ ...turnoDe, [c.militarId]: e.target.value })} className="w-28">
            {c.servicos.map((s) => <option key={s.turnoId} value={s.turnoId}>{s.nome}</option>)}
          </Selecao>
        )}
      </li>
    );
  };
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Trocar</DialogTitle>
          <DialogDescription>Ponha outro militar no lugar de {nomeAtual} ou mude {nomeAtual} de função neste turno.</DialogDescription>
        </DialogHeader>

        {escolha ? (
          <div className="grid gap-3">
            {escolha.tipo === 'vaga' ? (
              <p className="font-medium">Mudar {nomeAtual} para {escolha.vaga.funcao} do {escolha.vaga.guarnicao}?</p>
            ) : escolha.tipo === 'livre' ? (
              <>
                <p className="font-medium">Trocar {nomeAtual} por {escolha.livre.nomeGuerra}?</p>
                {escolha.semVoluntariado && <p className="text-sm text-pendencia">Não marcou voluntariado neste horário.</p>}
                {/* os mesmos avisos do "Remover": quem sai também deixa as vagas que acumula */}
                {acumulaCom.length > 0 && <p className="text-sm text-apagado">{nomeAtual} também sai de: {listaComE(acumulaCom)}.</p>}
              </>
            ) : (
              <>
                <p className="font-medium">{escolha.escalado.nomeGuerra} está no {escolha.onde}.</p>
                {escolha.permuta && <span className="w-fit rounded border border-linha px-1.5 text-xs font-medium">Trocar os serviços</span>}
                <p className="text-sm text-apagado">
                  {escolha.permuta ? `${nomeAtual} e ${escolha.escalado.nomeGuerra} trocam de lugar nos dois serviços.` : `${nomeAtual} e ${escolha.escalado.nomeGuerra} trocam de serviço.`}
                </p>
              </>
            )}
            {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={salvando} onClick={() => void confirmar()}>
                {escolha.tipo === 'livre' ? 'Trocar' : escolha.tipo === 'vaga' ? 'Mudar de função' : escolha.permuta ? 'Trocar os serviços' : 'Trocar os dois'}
              </Button>
              <Button type="button" variant="discreto" onClick={() => { setErro(null); setEscolha(null); }}>Voltar</Button>
            </div>
          </div>
        ) : (
          <>
            {opcoes.isPending && <Espera />}
            {opcoes.error && <p role="alert" className="text-alerta">{mensagemDe(opcoes.error)}</p>}
            {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
            {opcoes.data && (
              <Tabs value={aba} onValueChange={(v) => setAba(v as Aba)}>
                <TabsList aria-label="Como trocar">
                  <TabsTrigger value="militar">Por outro militar</TabsTrigger>
                  <TabsTrigger value="funcao">Por outra função</TabsTrigger>
                </TabsList>
                <TabsContent value="militar" className="grid gap-3 pt-2">
                {considera && (
                  <div className="grid gap-1">
                    <label htmlFor="tr-so-voluntarios" className="flex items-center gap-2 text-sm font-medium">
                      <Checkbox id="tr-so-voluntarios" checked={soVoluntarios} onChange={(e) => setSoVoluntarios(e.target.checked)} aria-describedby={soVoluntarios ? undefined : 'tr-so-voluntarios-ajuda'} />
                      Marcaram o voluntariado neste horário
                    </label>
                    {!soVoluntarios && <p id="tr-so-voluntarios-ajuda" className="text-apoio text-apagado">Quem não marcou o voluntariado neste horário. Dá para escalar mesmo assim, combinando com o militar.</p>}
                  </div>
                )}
                <section aria-label="Da unidade" className="grid gap-1.5">
                  <h3 className="text-sm font-medium">Da unidade</h3>
                  {daUnidade.length === 0 ? (
                    <p className="text-sm text-apagado">Ninguém livre pode ocupar este serviço agora.</p>
                  ) : (
                    <ul className="grid max-h-60 gap-1.5 overflow-y-auto">{daUnidade.map((c) => linhaDoLivre(c))}</ul>
                  )}
                </section>
                {externos.length > 0 && (
                  <section aria-label="Externos" className="grid gap-1.5">
                    <h3 className="text-sm font-medium">Externos</h3>
                    <ul className="grid max-h-40 gap-1.5 overflow-y-auto">{externos.map((c) => linhaDoLivre(c))}</ul>
                  </section>
                )}
                {fora.length > 0 && <p className="text-xs text-apagado">Ficaram de fora: {frasesDeFora(fora)}</p>}

                {opcoes.data.escalados.length > 0 && (
                  <section className="grid gap-2">
                    <h3 className="text-sm font-medium">Já escalados neste dia</h3>
                    <ul className="grid max-h-60 gap-2 overflow-y-auto">
                      {opcoes.data.escalados.map((e) => (
                        <li key={e.militarId} className="grid gap-1">
                          <p className="font-cond text-base font-semibold">{e.posto} {e.nomeGuerra}</p>
                          <ul className="grid gap-1">
                            {e.alocacoes.map((a) => (
                              <li key={a.alocacaoId}>
                                <button
                                  type="button"
                                  data-impede={impede === e.militarId ? '' : undefined}
                                  onClick={() => { setErro(null); setEscolha({ tipo: 'escalado', escalado: e, alocacaoId: a.alocacaoId, onde: a.onde, permuta: a.permuta }); }}
                                  className={`w-full rounded-md border px-3 py-2 text-left text-sm hover:bg-accent ${impede === e.militarId ? 'border-alerta ring-2 ring-alerta' : 'border-linha'}`}
                                >
                                  {a.onde}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                </TabsContent>
                <TabsContent value="funcao" className="grid gap-2 pt-2">
                  {opcoes.data.vagas.length === 0 ? (
                    <p className="text-sm text-apagado">Nenhuma outra vaga livre neste turno para ele.</p>
                  ) : (
                    <ul className="grid max-h-60 gap-1.5 overflow-y-auto">
                      {opcoes.data.vagas.map((v) => (
                        <li key={`${v.guarnicaoId}|${v.funcaoId}`}>
                          <button type="button" onClick={() => { setErro(null); setEscolha({ tipo: 'vaga', vaga: v }); }} className="w-full rounded-md border border-linha px-3 py-2 text-left text-sm hover:bg-accent">
                            {v.funcao} do {v.guarnicao}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </TabsContent>
              </Tabs>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
