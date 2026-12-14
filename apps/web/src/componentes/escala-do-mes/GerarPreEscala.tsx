import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Fragment, useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaPreEscala, gravarPreEscala } from '@/api/escala-do-mes';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Label } from '@/componentes/ui/label';
import { Espera } from '@/componentes/resposta/Espera';
import { BotaoDeAjuda } from '@/componentes/ajuda/BotaoDeAjuda';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * "Gerar pré-escala": a equipe do dia 1 (a detectada pelo mês anterior, que o escalante pode trocar), o resumo do que entra (a equipe no turno do Pronto e o Adm no
 * expediente) e a gravação. Não aloca guarnições: o escalante move cada um do turno para uma vaga, à mão. Gerar de novo só completa lacunas: ninguém é tirado e quem foi
 * removido não volta.
 */
export function GerarPreEscala({ escalaId, unidadeId, mes, aoFechar, aoGravar, aoAbrirPadroes }: { escalaId: string; unidadeId: string; mes: string; aoFechar: () => void; aoGravar: (resultado: { gravadas: number; acumulos: number }) => void; aoAbrirPadroes: () => void }) {
  const queryClient = useQueryClient();
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const previa = useQuery(consultaPreEscala(escalaId, unidadeId, mes, escolhida));
  const { salvando, travar } = useTrava();
  const p = previa.data;
  const equipeDoDia1 = escolhida ?? p?.equipeUsada?.id ?? '';
  const nomeDetectada = p?.equipes.find((e) => e.id === p.equipeDetectada.equipeId)?.nome;
  // 6.182: com funções padrão no mês (gravadas ou copiadas), a conta é de serviços e fala da função padrão; sem elas, a prévia é a de sempre
  const comPadrao = p ? p.naFuncaoPadrao + p.semFuncao.total > 0 : false;
  // 6.192: o que não coube como função e o que não coube como acúmulo (o militar entra na principal) vão em listas separadas
  const semFuncao = p?.naoCouberam.filter((n) => !n.acumulo) ?? [];
  const semAcumulo = p?.naoCouberam.filter((n) => n.acumulo) ?? [];

  const gravar = travar(async () => {
    setErro(null);
    try {
      aoGravar(await gravarPreEscala(queryClient, escalaId, unidadeId, mes, equipeDoDia1));
      aoFechar();
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });

  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          {/* a janela é modal: a ajuda abre aqui dentro, e não na janela flutuante (que ficaria inerte atrás) */}
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>Gerar pré-escala</DialogTitle>
            <BotaoDeAjuda chave="pre-escala" dentro />
          </div>
          <DialogDescription>
            {comPadrao
              ? 'Coloca a equipe de cada dia nos turnos do Pronto, cada um na sua função padrão, e o ADM no expediente dos dias úteis. Quem já está escalado não é mexido, a não ser para a reserva assumir a vaga de um titular afastado.'
              : 'Coloca a equipe de cada dia no turno do Pronto e o ADM no expediente dos dias úteis. Quem já está escalado não é mexido, e cada um vai para uma vaga depois, à mão.'}
          </DialogDescription>
        </DialogHeader>
        {previa.isPending && <Espera />}
        {previa.error && <p role="alert" className="text-alerta">{mensagemDe(previa.error)}</p>}
        {p && (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor="pe-equipe">Equipe do dia 1</Label>
              <Selecao id="pe-equipe" value={equipeDoDia1} onChange={(e) => setEscolhida(e.target.value || null)} className="w-56">
                {!equipeDoDia1 && <option value="">Escolha…</option>}
                {p.equipes.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
              </Selecao>
              <p className="text-sm text-apagado">
                {p.equipeNoMes
                  ? `O Pronto deste mês já começa com a equipe ${p.equipeNoMes.nome} no dia 1.`
                  : nomeDetectada
                    ? `Pelo mês anterior, o dia 1 é da equipe ${nomeDetectada}.`
                    : `Não deu para saber pelo mês anterior (${p.equipeDetectada.motivo}). Escolha a equipe do dia 1.`}
              </p>
            </div>
            {p.equipeUsada && (
              <div className="grid gap-1 text-sm">
                <p>Entram {comPadrao ? plural(p.entramNoTurno, 'serviço', 'serviços') : plural(p.entramNoTurno, 'militar', 'militares')} no turno do Pronto e {p.entramNoExpediente} no expediente.</p>
                {comPadrao && (
                  <p>
                    Na função padrão: {p.naFuncaoPadrao}. Sem função: {p.semFuncao.total}{p.semFuncao.semPadrao > 0 && `, ${p.semFuncao.semPadrao} deles de quem está sem padrão`}.{' '}
                    <button type="button" onClick={aoAbrirPadroes} className="font-medium text-tinta underline underline-offset-3">Funções padrão</button>
                  </p>
                )}
                {p.acumulos > 0 && <p>{plural(p.acumulos, 'acúmulo', 'acúmulos')} das funções padrão.</p>}
                {/* 6.163 (RN-139): os dias em que o mais antigo do Pronto sai na vaga do adjunto de dia, com o nome da função cadastrada; sem a função, o aviso da API já diz */}
                {p.adjuntos > 0 && p.funcaoDoAdjunto && <p>{`${plural(p.adjuntos, 'dia', 'dias')} com o ${p.funcaoDoAdjunto.toLowerCase()}.`}</p>}
                {p.removidosQueNaoVoltam > 0 && <p>{plural(p.removidosQueNaoVoltam, 'removido não volta', 'removidos não voltam')}.</p>}
              </div>
            )}
            {(p.naoCouberam.length > 0 || p.adjuntoTrocado.length > 0) && (
              <div role="status" aria-labelledby={semFuncao.length > 0 ? 'pe-motivos' : semAcumulo.length > 0 ? 'pe-acumulo' : 'pe-adjunto'} className="grid gap-2 rounded-controle bg-pendencia-fundo px-3 py-2.5 text-apoio leading-[18px]">
                {[
                  { id: 'pe-motivos', titulo: 'Entram sem função, por estes motivos', itens: semFuncao, unidade: ['serviço', 'serviços'] as const },
                  { id: 'pe-acumulo', titulo: 'Ficam sem o acúmulo, por estes motivos', itens: semAcumulo, unidade: ['acúmulo', 'acúmulos'] as const },
                ].filter((q) => q.itens.length > 0).map((q) => (
                  <Fragment key={q.id}>
                    <h5 id={q.id} className="text-corpo font-semibold text-pendencia">{q.titulo}</h5>
                    <ul className="grid gap-2">
                      {q.itens.map((n) => <ItemDoQuadro key={n.texto} texto={n.texto} contagem={plural(n.servicos, q.unidade[0]!, q.unidade[1]!)} />)}
                    </ul>
                  </Fragment>
                ))}
                {p.adjuntoTrocado.length > 0 && (
                  <>
                    <h5 id="pe-adjunto" className="text-corpo font-semibold text-pendencia">Adjunto trocado</h5>
                    <ul className="grid gap-2">
                      {p.adjuntoTrocado.map((t) => <ItemDoQuadro key={t} texto={t} comTitulo={false} />)}
                    </ul>
                  </>
                )}
              </div>
            )}
            {previa.isPlaceholderData && <p role="status" className="text-sm text-apagado">Atualizando…</p>}
            {p.avisos.filter((a) => a !== 'Escolha a equipe do dia 1.').map((a) => <p key={a} className="text-sm text-pendencia">{a}</p>)}
          </>
        )}
        {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
        <DialogFooter>
          <Button type="button" variant="secundario" onClick={aoFechar}>Cancelar</Button>
          <Button type="button" onClick={() => void gravar()} disabled={!p || previa.isPlaceholderData || !equipeDoDia1 || salvando}>Gravar pré-escala</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Um item do quadro âmbar: nos motivos, a primeira frase em negrito (o título) e, depois, o resto; o trecho do adjunto trocado vai em texto simples; `contagem` diz quantos serviços (ou acúmulos) ele pega. */
function ItemDoQuadro({ texto, contagem, comTitulo = true }: { texto: string; contagem?: string; comTitulo?: boolean }) {
  const corte = comTitulo ? texto.indexOf('. ') : -1;
  const titulo = corte === -1 ? texto : texto.slice(0, corte + 1);
  const resto = corte === -1 ? '' : texto.slice(corte + 2);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 before:mt-[7px] before:size-[5px] before:rounded-full before:bg-pendencia before:content-['']">
      <span>
        {comTitulo ? <b className="font-semibold">{titulo}</b> : titulo}{resto && ` ${resto}`}{contagem !== undefined && ` (${contagem})`}
      </span>
    </li>
  );
}
