import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Candidato, CandidatoEmChoque, Candidatos, EscaladoNoDia, TipoExtra, VagaDoTurno } from 'contratos';
import { useState } from 'react';
import { ErroApi, foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaTrocas, trocar } from '@/api/escala-do-mes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { AbasDeGrupos } from '@/componentes/AbasDeGrupos';
import { FAIXA_DE_NOTA_NA_LISTA, FAIXA_DE_NOTA_NO_CARTAO, NotaNaLista, useMarcasDeNota } from '@/componentes/militares/MarcaDeNota';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/tabs';
import { frasesDeFora, listaComE, livreNaChave } from '@/lib/escala';
import { dicaDosExtras, extrasDaEscolha, falaDosExtras, maximosDosExtras, type EscolhaDosExtras } from '@/lib/extras-do-mes';
import { hoje } from '@/lib/meses';
import { correspondeABusca } from '@/lib/texto';
import { BarraComparativa } from '@/componentes/grade/BarraComparativa';
import { Espera } from '@/componentes/resposta/Espera';
import { EtiquetaDoServico } from '@/componentes/escala-do-mes/EtiquetaDoServico';
import { ItemEmChoque } from '@/componentes/escala-do-mes/ItemEmChoque';
import { horarioDoTurno } from '@/lib/horario';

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
  const marcas = useMarcasDeNota(opcoes.data ? [...(opcoes.data.livres?.aptos ?? []), ...(opcoes.data.livres?.acumular ?? []), ...(opcoes.data.livres?.emChoque ?? []), ...(opcoes.data.escalados ?? [])].map((c) => c.militarId) : []);
  const dia0 = hoje();
  const [turnoDe, setTurnoDe] = useState<Record<string, string>>({});
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [aba, setAba] = useState<Aba>('militar');
  // 6.174: a chave de voluntariado abre marcada; só existe quando algum serviço do turno considera o voluntariado
  const [soVoluntarios, setSoVoluntarios] = useState(true);
  const [busca, setBusca] = useState('');
  const [abaDeGrupo, setAbaDeGrupo] = useState<string | null>(null);
  // como a pessoa deixou cada grupo: a confirmação desmonta a lista, e o "Voltar" a monta de novo como estava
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
  // 6.260: quem a recusa disse que impede a troca: a aba dele abre sozinha, para o contorno aparecer
  const abaDoImpede = !impede ? null : daUnidade.some(({ c }) => c.militarId === impede) ? 'unidade' : externos.some(({ c }) => c.militarId === impede) ? 'externos' : acumulando.some((i) => i.militarId === impede) ? 'acumulando' : emChoque.some((i) => i.militarId === impede) ? 'emChoque' : escalados.some((i) => i.militarId === impede) ? 'escalados' : null;
  const dd = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
  const fora = opcoes.data?.livres.fora ?? [];
  // 6.295 (item 257): a barra de PJES ou de diárias do Escolher militar, com a mesma regra da 6.286: a barra segue o serviço da escolha (Pronto, Saldo e Expediente ficam sem); o máximo é por tipo e vem de todos os candidatos
  // da resposta (os três grupos, antes da chave e da busca); a ordem (quem tirou menos primeiro) é a que o servidor mandou
  const tiposDe = (servicos: { tipoExtra?: TipoExtra }[]) => servicos.flatMap((x) => (x.tipoExtra ? [x.tipoExtra] : []));
  const maximos = maximosDosExtras([
    ...(opcoes.data?.livres.aptos ?? []).map((c) => ({ extrasDoMes: c.extrasDoMes, tipos: tiposDe([...c.servicos, ...(c.servicosSemVoluntariado ?? [])]) })),
    ...(opcoes.data?.livres.emChoque ?? []).map((c) => ({ extrasDoMes: c.extrasDoMes, tipos: tiposDe(c.servicos) })),
    ...(opcoes.data?.livres.acumular ?? []).map((c) => ({ extrasDoMes: c.extrasDoMes, tipos: tiposDe([c]) })),
  ]);
  const barraDaEscolha = (escolha: EscolhaDosExtras | null) =>
    escolha ? <BarraComparativa valor={escolha.quantidade} maximo={maximos[escolha.tipo]} dica={dicaDosExtras(escolha, data.slice(0, 7))} className="w-20 shrink-0" /> : null;
  const linhaDoLivre = ({ c, servicos, mesmoAssim }: { c: Candidato; servicos: Candidato['servicos']; mesmoAssim: (turnoId: string) => boolean }) => {
    // o serviço que a pessoa escolheu só vale se ainda está na lista (desmarcar e marcar a chave muda os serviços do militar)
    const escolhido = turnoDe[c.militarId];
    const turnoId = escolhido && servicos.some((s) => s.turnoId === escolhido) ? escolhido : servicos[0]!.turnoId;
    const semVol = mesmoAssim(turnoId);
    // 6.295: a barra é a do serviço que está escolhido na etiqueta (o tipo dele), e não a da vaga
    const extras = extrasDaEscolha(c.extrasDoMes, servicos.find((x) => x.turnoId === turnoId)?.tipoExtra);
    // 6.260: o serviço (quando dá para trocar) é uma etiqueta dentro da placa, na ponta direita; a placa reserva o espaço dela
    const comEtiqueta = servicos.length > 1;
    return (
      <li key={c.militarId} className="relative">
        <button
          type="button"
          data-impede={impede === c.militarId ? '' : undefined}
          data-faixa-de-nota={marcas[c.militarId] ? '' : undefined}
          onClick={() => { setErro(null); setEscolha({ tipo: 'livre', livre: c, turnoId, semVoluntariado: semVol }); }}
          className={`flex w-full min-w-0 flex-wrap items-baseline gap-x-2 rounded-md border px-3 py-2 text-left hover:bg-accent ${impede === c.militarId ? 'border-alerta ring-2 ring-alerta' : 'border-linha'} ${marcas[c.militarId] ? FAIXA_DE_NOTA_NO_CARTAO : ''} ${comEtiqueta ? 'pr-32' : ''}`}
        >
          {/* 6.295: com a barra, o nome acessível começa por quem e quantos ("Trocar por SOUZA, tirou 3 PJES") e segue com o resto, que continua sendo lido */}
          {extras && <span className="sr-only">Trocar por {c.nomeGuerra}, {falaDosExtras(extras)}. </span>}
          <span className="text-xs text-apagado">{c.posto}</span>
          <span className="font-cond text-base font-semibold">{c.nomeGuerra}</span>
          <span className="text-xs text-apagado">{c.equipe ?? 'ADM'}</span>
          {extras && <span className="ml-auto">{barraDaEscolha(extras)}</span>}
          <NotaNaLista marca={marcas[c.militarId]} hoje={dia0} noCartao />
        </button>
        {comEtiqueta && <EtiquetaDoServico servicos={servicos} turnoId={turnoId} aoTrocar={(t) => setTurnoDe({ ...turnoDe, [c.militarId]: t })} nome={c.nomeGuerra} />}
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
                    ? `${escolha.c.nomeGuerra} está em ${escolha.s.choque.servico}, ${dd(escolha.s.choque.data)} das ${horarioDoTurno(escolha.s.choque.inicio, escolha.s.choque.fim)}. Tirar de lá e pôr no lugar de ${nomeAtual}?`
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
                <AbasDeGrupos
                  rotulo="Quem pode trocar"
                  comBusca={busca.trim() !== ''}
                  irPara={abaDoImpede}
                  guardada={abaDeGrupo}
                  aoEscolher={setAbaDeGrupo}
                  abas={[
                    { chave: 'unidade', titulo: 'Da unidade', quantos: daUnidade.length, conteudo: <ul className="grid gap-1.5">{daUnidade.map((x) => linhaDoLivre(x))}</ul> },
                    { chave: 'externos', titulo: 'Externos', quantos: externos.length, conteudo: <ul className="grid gap-1.5">{externos.map((x) => linhaDoLivre(x))}</ul> },
                    { chave: 'acumulando', titulo: 'Acumulando', quantos: acumulando.length, conteudo: (
                      <ul className="grid gap-1.5">
                    {acumulando.map((item) => (
                      <li key={item.alocacaoId} className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-impede={impede === item.militarId ? '' : undefined}
                          data-faixa-de-nota={marcas[item.militarId] ? '' : undefined}
                          onClick={() => { setErro(null); setEscolha({ tipo: 'acumular', item }); }}
                          className={`flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 rounded-md border px-3 py-2 text-left hover:bg-accent ${impede === item.militarId ? 'border-alerta ring-2 ring-alerta' : 'border-linha'} ${marcas[item.militarId] ? FAIXA_DE_NOTA_NO_CARTAO : ''}`}
                        >
                          {extrasDaEscolha(item.extrasDoMes, item.tipoExtra) && <span className="sr-only">Trocar por {item.nomeGuerra}, {falaDosExtras(extrasDaEscolha(item.extrasDoMes, item.tipoExtra)!)}. </span>}
                          <span className="text-xs text-apagado">{item.posto}</span>
                          <span className="font-cond text-base font-semibold">{item.nomeGuerra}</span>
                          <span className="text-xs text-apagado">hoje em {item.vaga}</span>
                          {extrasDaEscolha(item.extrasDoMes, item.tipoExtra) && <span className="ml-auto">{barraDaEscolha(extrasDaEscolha(item.extrasDoMes, item.tipoExtra))}</span>}
                          <NotaNaLista marca={marcas[item.militarId]} hoje={dia0} noCartao />
                        </button>
                      </li>
                    ))}
                  </ul>
                    ) },
                    { chave: 'emChoque', titulo: 'Em choque', quantos: emChoque.length, conteudo: (
                      <ul className="grid gap-2">
                    {emChoque.map((c) => (
                      <ItemEmChoque key={c.militarId} c={c} marca={marcas[c.militarId]} barraDoServico={(x) => barraDaEscolha(extrasDaEscolha(c.extrasDoMes, x.tipoExtra))} dataDaVaga={data} salvando={salvando} rotuloDoBotao="Tirar e trocar" impede={impede === c.militarId} aoResolver={(s) => { setErro(null); setEscolha({ tipo: 'choque', c, s }); }} />
                    ))}
                  </ul>
                    ) },
                    { chave: 'escalados', titulo: 'Já escalados neste dia', quantos: escalados.length, conteudo: (
                      <ul className="grid gap-2">
                    {escalados.map((e) => (
                      <li key={e.militarId} data-faixa-de-nota={marcas[e.militarId] ? '' : undefined} className={`grid gap-1 ${marcas[e.militarId] ? `pl-3 ${FAIXA_DE_NOTA_NA_LISTA}` : ''}`}>
                        <p className="flex items-baseline gap-x-2 font-cond text-base font-semibold">{e.posto} {e.nomeGuerra}</p>
                        <NotaNaLista marca={marcas[e.militarId]} hoje={dia0} />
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
                    ) },
                  ]}
                >
                  {fora.length > 0 && <p className="text-xs text-apagado">Ficaram de fora: {frasesDeFora(fora)}</p>}
                </AbasDeGrupos>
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
