import { useQuery, useQueryClient } from '@tanstack/react-query';
import { textoHora, type Candidato, type CandidatoEmChoque, type Candidatos, type EscaladoNoDia, type VagaDoTurno } from 'contratos';
import { useState } from 'react';
import { ErroApi, foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaTrocas, trocar } from '@/api/escala-do-mes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { GrupoRecolhivel } from '@/componentes/GrupoRecolhivel';
import { FAIXA_DE_NOTA_NA_LISTA, MarcaDeNota, TextoDaNota, useMarcasDeNota, useNotaMostrada } from '@/componentes/militares/MarcaDeNota';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';
import { frasesDeFora, listaComE, livreNaChave } from '@/lib/escala';
import { hoje } from '@/lib/meses';
import { correspondeABusca } from '@/lib/texto';
import { Espera } from '@/componentes/resposta/Espera';
import { ItemEmChoque } from '@/componentes/escala-do-mes/ItemEmChoque';

type Escolha =
  | { tipo: 'livre'; livre: Candidato; turnoId: string; semVoluntariado: boolean }
  | { tipo: 'acumular'; item: Candidatos['acumular'][number] }
  | { tipo: 'choque'; c: CandidatoEmChoque; s: CandidatoEmChoque['servicos'][number] }
  | { tipo: 'escalado'; escalado: EscaladoNoDia; alocacaoId: string; onde: string; permuta: boolean }
  | { tipo: 'vaga'; vaga: VagaDoTurno };

/** As abas do "Trocar": por outro militar (o que já existia) ou por outra função, do mesmo militar, no mesmo turno (6.74). */
type Aba = 'militar' | 'funcao';

/**
 * "Trocar" um serviço: "Por outro militar" (um militar livre, da unidade ou externo; quem já está noutra vaga do turno e acumula a vaga (6.174.1); quem está em choque e é tirado de lá (6.174.1); ou de lugar com quem já está escalado no dia: o diálogo mostra onde ele está antes de confirmar;
 * entre dois serviços ordinários o botão diz "Trocar os serviços": a troca do painel do dia não é permuta, 6.109) ou "Por outra função" (o mesmo militar vai para outra vaga livre do mesmo turno, 6.74). A recusa fica no diálogo.
 * Em "Por outro militar", a busca e os grupos que abrem e fecham (6.189): só "Já escalados neste dia" abre fechado.
 */
export function TrocarServico({ alocacaoId, nomeAtual, acumulaCom, data, aoFechar }: { alocacaoId: string; nomeAtual: string; acumulaCom: string[]; /** o dia da vaga: o choque de outro dia diz "do dia dd/mm" */ data: string; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const opcoes = useQuery(consultaTrocas(alocacaoId));
  // 6.237: a bolinha de quem tem nota aberta, ao lado do nome; uma consulta para a lista toda. Nada bloqueia a troca
  const [notaAberta, alternarNota] = useNotaMostrada();
  const marcas = useMarcasDeNota(opcoes.data ? [...(opcoes.data.livres?.aptos ?? []), ...(opcoes.data.livres?.acumular ?? []), ...(opcoes.data.livres?.emChoque ?? []), ...(opcoes.data.escalados ?? [])].map((c) => c.militarId) : []);
  const dia0 = hoje();
  const [turnoDe, setTurnoDe] = useState<Record<string, string>>({});
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [aba, setAba] = useState<Aba>('militar');
  // 6.174: a chave de voluntariado abre marcada; só existe quando algum serviço do turno considera o voluntariado
  const [soVoluntarios, setSoVoluntarios] = useState(true);
  const [busca, setBusca] = useState('');
  // como a pessoa deixou cada grupo: a confirmação desmonta a lista, e o "Voltar" a monta de novo como estava
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});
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
        escolha.tipo === 'livre' ? { militarId: escolha.livre.militarId, turnoId: escolha.turnoId } : escolha.tipo === 'acumular' ? { acumularEm: escolha.item.alocacaoId } : escolha.tipo === 'choque' ? { militarId: escolha.c.militarId, turnoId: escolha.s.turnoId, resolverChoque: escolha.s.choque.tipo === 'alocacao' ? { alocacaoId: escolha.s.choque.alocacaoId } : { expediente: true as const } } : escolha.tipo === 'vaga' ? { paraVaga: { guarnicaoId: escolha.vaga.guarnicaoId, funcaoId: escolha.vaga.funcaoId } } : { comAlocacaoId: escolha.alocacaoId },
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
  // a chave: marcada, só quem marcou o horário (sem `voluntario: false`); desmarcada, quem não marcou (o escalante pode escalar mesmo assim) e, nos livres, também quem só falta o horário de outro serviço (`livreNaChave`, 6.221). Sem a chave, todos aparecem
  const passaNaChave = (c: { voluntario?: false }) => !considera || (soVoluntarios ? c.voluntario !== false : c.voluntario === false);
  // quem a recusa disse que impede a troca fica à vista no grupo dele, bata ou não com a busca (6.194)
  const naBusca = (c: { militarId: string; nomeGuerra: string; matricula: string }) => c.militarId === impede || correspondeABusca(`${c.nomeGuerra} ${c.matricula}`, busca);
  const visivel = (c: { militarId: string; nomeGuerra: string; matricula: string; voluntario?: false }) => naBusca(c) && passaNaChave(c);
  // 6.221: quem já é livre no Pronto e só não marcou o JES também aparece com a chave desmarcada, com o JES na frente (`livreNaChave`)
  const livres = (opcoes.data?.livres.aptos ?? []).flatMap((c) => {
    const naChave = livreNaChave(c, considera, soVoluntarios);
    return naChave && naBusca(c) ? [{ c, ...naChave }] : [];
  });
  const daUnidade = livres.filter(({ c }) => !c.externo);
  const externos = livres.filter(({ c }) => c.externo);
  // 6.174.1: quem já está noutra vaga do turno (acumula a vaga de quem sai) e quem está em choque (é tirado de lá): a mesma chave vale para os dois
  const acumulando = (opcoes.data?.livres.acumular ?? []).filter(visivel);
  const emChoque = (opcoes.data?.livres.emChoque ?? []).filter(visivel);
  // quem já está escalado no dia: só a busca vale (a chave do voluntariado é de quem está livre)
  const escalados = (opcoes.data?.escalados ?? []).filter(naBusca);
  /** O cabeçalho e o estado de um grupo. O grupo de quem impede a troca abre sozinho, para o contorno dele aparecer. */
  const grupo = (titulo: string, itens: { militarId: string }[], abreAberto = true) => ({
    titulo,
    quantos: itens.length,
    comBusca: busca.trim() !== '',
    abertoAoAbrir: itens.some((i) => i.militarId === impede) || (abertos[titulo] ?? abreAberto),
    aoAlternar: (aberto: boolean) => setAbertos((a) => ({ ...a, [titulo]: aberto })),
  });
  const dd = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
  const fora = opcoes.data?.livres.fora ?? [];
  const linhaDoLivre = ({ c, servicos, mesmoAssim }: { c: Candidato; servicos: Candidato['servicos']; mesmoAssim: (turnoId: string) => boolean }) => {
    // o serviço que a pessoa escolheu só vale se ainda está na lista (desmarcar e marcar a chave muda os serviços do militar)
    const escolhido = turnoDe[c.militarId];
    const turnoId = escolhido && servicos.some((s) => s.turnoId === escolhido) ? escolhido : servicos[0]!.turnoId;
    const semVol = mesmoAssim(turnoId);
    return (
      <li key={c.militarId} data-faixa-de-nota={marcas[c.militarId] ? '' : undefined} className={`flex flex-wrap items-center gap-2 ${marcas[c.militarId] ? FAIXA_DE_NOTA_NA_LISTA : ''}`}>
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
        <MarcaDeNota marca={marcas[c.militarId]} hoje={dia0} aoTocar={() => alternarNota(c.militarId)} aberta={notaAberta === c.militarId} />
        {servicos.length > 1 && (
          <Selecao aria-label={`Serviço de ${c.nomeGuerra}`} value={turnoId} onChange={(e) => setTurnoDe({ ...turnoDe, [c.militarId]: e.target.value })} className="w-28">
            {servicos.map((s) => <option key={s.turnoId} value={s.turnoId}>{s.nome}</option>)}
          </Selecao>
        )}
        {marcas[c.militarId] && notaAberta === c.militarId && <TextoDaNota marca={marcas[c.militarId]!} hoje={dia0} />}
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
            ) : escolha.tipo === 'acumular' ? (
              <>
                <p className="font-medium">Trocar {nomeAtual} por {escolha.item.nomeGuerra}, que acumula esta vaga com {escolha.item.vaga}?</p>
                {escolha.item.voluntario === false && <p className="text-sm text-pendencia">Não marcou voluntariado neste horário.</p>}
                {acumulaCom.length > 0 && <p className="text-sm text-apagado">{nomeAtual} também sai de: {listaComE(acumulaCom)}.</p>}
              </>
            ) : escolha.tipo === 'choque' ? (
              <>
                <p className="font-medium">
                  {escolha.s.choque.tipo === 'alocacao'
                    ? `${escolha.c.nomeGuerra} está em ${escolha.s.choque.servico}, ${dd(escolha.s.choque.data)} das ${textoHora(escolha.s.choque.inicio)} às ${textoHora(escolha.s.choque.fim)}. Tirar de lá e pôr no lugar de ${nomeAtual}?`
                    : `${escolha.c.nomeGuerra} está de expediente em ${dd(escolha.s.choque.data)}. Tirar do expediente e pôr no lugar de ${nomeAtual}?`}
                </p>
                {escolha.c.voluntario === false && <p className="text-sm text-pendencia">Não marcou voluntariado neste horário.</p>}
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
                {escolha.tipo === 'livre' || escolha.tipo === 'acumular' ? 'Trocar' : escolha.tipo === 'choque' ? 'Tirar e trocar' : escolha.tipo === 'vaga' ? 'Mudar de função' : escolha.permuta ? 'Trocar os serviços' : 'Trocar os dois'}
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
                <Input aria-label="Buscar por nome ou matrícula" placeholder="Buscar por nome ou matrícula" value={busca} onChange={(e) => setBusca(e.target.value)} />
                {considera && (
                  <div className="grid gap-1">
                    <label htmlFor="tr-so-voluntarios" className="flex items-center gap-2 text-sm font-medium">
                      <Checkbox id="tr-so-voluntarios" checked={soVoluntarios} onChange={(e) => setSoVoluntarios(e.target.checked)} aria-describedby={soVoluntarios ? undefined : 'tr-so-voluntarios-ajuda'} />
                      Marcaram o voluntariado neste horário
                    </label>
                    {!soVoluntarios && <p id="tr-so-voluntarios-ajuda" className="text-apoio text-apagado">Quem não marcou o voluntariado neste horário. Dá para escalar mesmo assim, combinando com o militar.</p>}
                  </div>
                )}
                <GrupoRecolhivel {...grupo('Da unidade', daUnidade.map(({ c }) => c))}>
                  <ul className="grid gap-1.5">{daUnidade.map((x) => linhaDoLivre(x))}</ul>
                </GrupoRecolhivel>
                <GrupoRecolhivel {...grupo('Externos', externos.map(({ c }) => c))}>
                  <ul className="grid gap-1.5">{externos.map((x) => linhaDoLivre(x))}</ul>
                </GrupoRecolhivel>
                <GrupoRecolhivel {...grupo('Acumulando', acumulando)}>
                  <ul className="grid gap-1.5">
                    {acumulando.map((item) => (
                      <li key={item.alocacaoId} data-faixa-de-nota={marcas[item.militarId] ? '' : undefined} className={`flex flex-wrap items-center gap-2 ${marcas[item.militarId] ? FAIXA_DE_NOTA_NA_LISTA : ''}`}>
                        <button
                          type="button"
                          data-impede={impede === item.militarId ? '' : undefined}
                          onClick={() => { setErro(null); setEscolha({ tipo: 'acumular', item }); }}
                          className={`flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 rounded-md border px-3 py-2 text-left hover:bg-accent ${impede === item.militarId ? 'border-alerta ring-2 ring-alerta' : 'border-linha'}`}
                        >
                          <span className="text-xs text-apagado">{item.posto}</span>
                          <span className="font-cond text-base font-semibold">{item.nomeGuerra}</span>
                          <span className="text-xs text-apagado">hoje em {item.vaga}</span>
                        </button>
                        <MarcaDeNota marca={marcas[item.militarId]} hoje={dia0} aoTocar={() => alternarNota(item.militarId)} aberta={notaAberta === item.militarId} />
                        {marcas[item.militarId] && notaAberta === item.militarId && <TextoDaNota marca={marcas[item.militarId]!} hoje={dia0} />}
                      </li>
                    ))}
                  </ul>
                </GrupoRecolhivel>
                <GrupoRecolhivel {...grupo('Em choque', emChoque)}>
                  <ul className="grid gap-2">
                    {emChoque.map((c) => (
                      <ItemEmChoque key={c.militarId} c={c} marca={marcas[c.militarId]} notaAberta={notaAberta === c.militarId} aoTocarNaNota={() => alternarNota(c.militarId)} dataDaVaga={data} salvando={salvando} rotuloDoBotao="Tirar e trocar" impede={impede === c.militarId} aoResolver={(s) => { setErro(null); setEscolha({ tipo: 'choque', c, s }); }} />
                    ))}
                  </ul>
                </GrupoRecolhivel>
                {fora.length > 0 && <p className="text-xs text-apagado">Ficaram de fora: {frasesDeFora(fora)}</p>}

                <GrupoRecolhivel {...grupo('Já escalados neste dia', escalados, false)}>
                  <ul className="grid gap-2">
                    {escalados.map((e) => (
                      <li key={e.militarId} className="grid gap-1">
                        <p className="flex items-baseline gap-x-2 font-cond text-base font-semibold">{e.posto} {e.nomeGuerra}<MarcaDeNota marca={marcas[e.militarId]} hoje={dia0} aoTocar={() => alternarNota(e.militarId)} aberta={notaAberta === e.militarId} className="self-center" /></p>
                        {marcas[e.militarId] && notaAberta === e.militarId && <TextoDaNota marca={marcas[e.militarId]!} hoje={dia0} />}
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
                </GrupoRecolhivel>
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
