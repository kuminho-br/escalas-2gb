import { ArrowLeftRight, CircleAlert, Copy, Ellipsis } from 'lucide-react';
import { useId, type CSSProperties, type ReactNode } from 'react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/componentes/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { estiloDaMarca } from '@/lib/cores';

/** Uma ação do menu da placa. "Remover do turno" é o texto de quem está em "Sem guarnição". */
export type AcaoDaPlaca = { rotulo: 'Trocar militar' | 'Remover da vaga' | 'Remover do turno'; aoEscolher: () => void };

export type PropsDaPlaca = {
  patente: string;
  nome: string;
  matricula?: string;
  /** O serviço de quem ocupa o lugar: a faixa de 5 px na cor do cadastro e o selo do serviço no canto de cima, à direita (o Pronto também, 6.125). */
  servico?: { nome: string; cor: string };
  /** "Chefe ABT": o selo cinza do acúmulo, no canto de baixo, na linha da matrícula ("acumula com Chefe ABT"). Não esconde o serviço nem a cota (6.125). */
  acumulaCom?: string;
  estado?: 'normal' | 'escolhida' | 'choque';
  /** A frase do choque, embaixo da placa (só com `estado="choque"`). */
  choque?: string;
  acoes?: AcaoDaPlaca[];
  /** O nome do botão das ações; sem ele, "Ações de {nome}". */
  rotuloDasAcoes?: string;
  /** Com isto a placa inteira é um botão (o trecho da linha do tempo): não tem o menu das ações. */
  aoClicar?: () => void;
  rotuloAcessivel?: string;
  /** A dica (o title): sem ela, patente, nome, matrícula e serviço. A linha do tempo põe o horário do trecho. */
  dica?: string;
  /** O nome do serviço só aparece quando a própria placa é larga (14 rem): no trecho estreito da linha do tempo ele não ocupa linha. */
  servicoSoSeAmplo?: boolean;
  /** O horário que aparece ao focar ou tocar o trecho da linha do tempo. Fica na linha da matrícula, ao lado dela (a matrícula não sai do lugar). */
  horarioEmbaixo?: ReactNode;
  /** Mais uma informação de quem usa (a CNH, a lotação, "acumula"): uma linha própria, depois da matrícula. */
  extra?: ReactNode;
  /** Uma linha depois do `extra`, em qualquer largura (o "vem do dia 30" do turno que continua de ontem, 6.106). */
  nota?: ReactNode;
  /** Só a faixa na cor do serviço, sem o nome dele: onde o grupo já diz o serviço (o bloco "Sem escala", 6.106). */
  semNomeDoServico?: boolean;
  /**
   * O serviço está numa permuta autorizada (6.85, 6.97, 6.112, 6.125): quem saiu fica numa linha própria no alto da placa, em qualquer largura, com o selo "Saiu" e o nome riscado e claro, e uma
   * linha tracejada o separa de quem assume (patente, nome e matrícula, embaixo). `numero` vai na dica ("Permuta nº 12/2026").
   */
  permuta?: { deixou: string; numero?: string };
  /** O nome do tipo do afastamento que cobre o dia do serviço mantido (6.175: "Curso"): um selo no tom de aviso, na linha da patente, antes do selo do serviço, e na dica. */
  afastamento?: string;
  /** Antes do nome de guerra (a bolinha de quem tem nota aberta, 6.237). */
  antesDoNome?: ReactNode;
  /** O que vem logo depois do nome (a etiqueta da nota das Escalas, 6.248). */
  depoisDoNome?: ReactNode;
  /** Na frente da matrícula (a barra da cota de saldo do Adm, 6.38). */
  antesDaMatricula?: ReactNode;
  /** Dentro do selo do serviço, depois do nome (o "2/6" da cota de saldo, 6.38). */
  depoisDoServico?: ReactNode;
  role?: string;
  className?: string;
  style?: CSSProperties;
};

/** O serviço Pronto é o de todo dia. Desde a 6.125 a placa o nomeia como os outros (o selo do serviço aparece sempre); quem precisa distinguir o Pronto ainda usa esta função. */
export const ehServicoPronto = (nome: string) => nome.trim().toLowerCase() === 'pronto';

/**
 * A placa do sistema de estilo: um militar num lugar, uma informação por linha (6.112). Borda de 1 px `linha`, raio de controle, sombra apoiada e a faixa do serviço de 5 px à esquerda.
 * De cima para baixo: na permuta, quem saiu (o selo "Saiu" e o nome riscado, com os três pontinhos na ponta) e a linha tracejada; a patente (com o serviço à direita, que desce uma linha se não couber,
 * e os três pontinhos na ponta, quando não há permuta); o nome de guerra; a matrícula.
 * Nada é cortado com reticências: o nome comprido quebra entre as palavras (no meio, só se a palavra sozinha não couber) e a placa cresce para baixo. A ordem no documento é a que o leitor de
 * tela lê (patente, nome, permuta, matrícula e serviço); a ordem na tela vem de `order`.
 */
export function Placa({ patente, nome, matricula, servico, acumulaCom, estado = 'normal', choque, acoes, rotuloDasAcoes, aoClicar, rotuloAcessivel, dica: dicaDeFora, servicoSoSeAmplo, horarioEmbaixo, extra, nota, semNomeDoServico, permuta, afastamento, antesDoNome, depoisDoNome, antesDaMatricula, depoisDoServico, role, className, style }: PropsDaPlaca) {
  const idDoChoque = useId();
  const semQuemAssume = !patente && !nome;
  const dica = dicaDeFora ?? [`${patente} ${nome}`.trim(), matricula, servico?.nome, afastamento && `afastamento: ${afastamento}`, acumulaCom && `acumula com ${acumulaCom}`, permuta && `no lugar de ${permuta.deixou}${permuta.numero ? ` (permuta nº ${permuta.numero})` : ''}`].filter(Boolean).join(', ');
  // o selo do serviço aparece sempre que a placa tem o serviço e não o dispensa (6.125: o Pronto também, e o acúmulo não toma mais o lugar dele)
  const comSeloDoServico = !!servico && !semNomeDoServico;
  const com = estado === 'choque' && choque;
  const temAcoes = !aoClicar && !!acoes && acoes.length > 0;
  const classe = cn(
    servicoSoSeAmplo && '@container',
    'relative flex min-h-(--altura-controle) min-w-0 items-center overflow-hidden rounded-controle border bg-superficie py-0.5 pr-1 pl-[15px] text-left shadow-apoiada',
    estado === 'normal' && 'border-linha hover:border-encaixe hover:bg-passa has-[[data-state=open]]:border-tinta has-[[data-state=open]]:ring-1 has-[[data-state=open]]:ring-tinta',
    estado === 'escolhida' && 'border-tinta ring-1 ring-tinta',
    estado === 'choque' && 'border-alerta ring-1 ring-alerta',
    className,
  );
  const corpo = (
    <>
      <i aria-hidden data-faixa-servico className="absolute inset-y-0 left-0 w-[5px] bg-linha" style={servico ? estiloDaMarca(servico.cor) : undefined} />
      <span data-linhas className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 leading-tight">
        {/* com as ações, a primeira linha tem a altura do botão delas, que fica na ponta direita */}
        {/* a linha da patente tem 28 px com os pontinhos; com a permuta, os pontinhos sobem para a linha de quem saiu e ela baixa para 22 px (mockup aprovado, 6.125) */}
        {!semQuemAssume && <span data-linha className={cn('order-1 text-apoio font-medium text-apagado', permuta ? 'flex min-h-5.5 items-center' : temAcoes && 'flex min-h-7 items-center')}>{patente}</span>}
        {!semQuemAssume && <span data-linha className="order-4 min-w-0 basis-full break-words font-cond text-corpo font-semibold tracking-[0.01em]">{antesDoNome}{nome}{depoisDoNome}</span>}
        {permuta && (
          <>
            <span data-linha data-permuta-de title={permuta.numero ? `Permuta nº ${permuta.numero}` : 'Permuta'} className={cn('order-first flex min-h-7 min-w-0 basis-full flex-wrap items-center gap-x-2 text-apoio text-apagado', temAcoes && 'pr-7')}>
              <span className="sr-only">Permuta:</span>
              <span data-selo-saiu className="inline-flex items-center gap-1 rounded-sm bg-passa py-px pr-1.5 pl-1 leading-3.75 font-medium">
                <ArrowLeftRight aria-hidden className="size-3 shrink-0" strokeWidth={2} />
                {/* no trecho estreito da linha do tempo (55 px a 390 px) a palavra não cabe e a placa a cortaria: abaixo de 14 rem fica só o ⇄ (o leitor de tela ouve "Permuta: Saiu") */}
                <span className={cn(servicoSoSeAmplo && 'hidden @min-[14rem]:inline')}>Saiu</span>
              </span>
              <s className="min-w-0 break-words decoration-1">{permuta.deixou}</s>
            </span>
            {/* a linha tracejada de 1 px: começa onde a faixa do serviço acaba (11 px antes do texto) e vai até o fim da linha; só há quem separar se alguém assume */}
            {!semQuemAssume && <span aria-hidden data-divisoria className="order-[-9998] mt-[3px] mb-0.5 -ml-[11px] block h-0 grow basis-full border-t border-dashed border-linha" />}
          </>
        )}
        {(matricula || horarioEmbaixo || antesDaMatricula || acumulaCom) && (
          <span data-linha className="order-5 flex min-w-0 basis-full flex-wrap items-center gap-x-1.5 gap-y-0.5 text-apoio text-apagado">
            {antesDaMatricula}
            {matricula && <span data-matricula>{matricula}</span>}
            {horarioEmbaixo && <span data-horario>{horarioEmbaixo}</span>}
            {/* o selo cinza do acúmulo, no canto de baixo: a outra vaga; o texto quebra dentro do selo, que cresce para baixo */}
            {acumulaCom && (
              <span data-selo-acumulo className={cn('mr-0.5 mb-0.5 ml-auto inline-flex max-w-full min-h-5 min-w-0 items-center gap-1 rounded-sm border border-transparent bg-selo-acumulo px-1.5 py-0.5 text-apoio leading-3.5 text-tinta', servicoSoSeAmplo && 'hidden @min-[14rem]:inline-flex')}>
                <Copy aria-hidden className="mt-[3px] size-[11px] shrink-0 text-apagado" strokeWidth={2} />
                <span className="min-w-0 break-words">
                  <span className="sr-only">acumula com </span>
                  {acumulaCom}
                </span>
              </span>
            )}
          </span>
        )}
        {extra && <span data-linha className="order-6 min-w-0 basis-full break-words text-apoio text-apagado">{extra}</span>}
        {nota && <span data-linha data-nota className="order-7 min-w-0 basis-full break-words text-apoio font-medium text-tinta">{nota}</span>}
        {/* o selo do serviço divide a primeira linha com a patente, à direita; sem espaço, desce uma linha (6.112). A cota de saldo fica dentro dele, depois do nome. O selo do afastamento (6.175) vai
            no mesmo bloco, antes do selo do serviço: os dois quebram entre si, à direita, e descem juntos */}
        {(comSeloDoServico || afastamento) && (
          <span data-linha className={cn('order-2 ml-auto flex max-w-full min-w-0 items-center text-right', afastamento && 'flex-wrap justify-end gap-x-1 gap-y-0.5', permuta && temAcoes ? 'mr-0' : temAcoes ? 'mr-7' : 'mr-1', servicoSoSeAmplo && 'hidden @min-[14rem]:flex')}>
            {afastamento && (
              <span data-selo-afastamento className="inline-flex max-w-full min-h-5 min-w-0 items-center rounded-sm bg-pendencia-fundo px-1.5 py-px text-left text-apoio leading-3.5 font-medium text-pendencia">
                <span className="min-w-0 break-words">
                  <span className="sr-only">afastamento: </span>
                  {afastamento}
                </span>
              </span>
            )}
            {comSeloDoServico && (
              <span data-selo-servico className="inline-flex max-w-full min-h-5 min-w-0 items-center gap-1 rounded-sm border border-linha bg-superficie px-1.5 py-px text-apoio leading-3.5 font-medium text-tinta">
                <i aria-hidden data-quadradinho className="size-[7px] shrink-0 rounded-xs" style={estiloDaMarca(servico.cor)} />
                <span className="min-w-0 break-words">{servico.nome}</span>
                {depoisDoServico && <span className="shrink-0">{depoisDoServico}</span>}
              </span>
            )}
          </span>
        )}
      </span>
    </>
  );
  const placa = aoClicar ? (
    <button type="button" data-placa title={dica} aria-label={rotuloAcessivel} onClick={aoClicar} className={cn(classe, 'w-full focus-visible:z-10')} style={style}>
      {corpo}
    </button>
  ) : (
    <div data-placa role={role} title={dica} aria-label={rotuloAcessivel} aria-describedby={com ? idDoChoque : undefined} className={classe} style={style}>
      {corpo}
      {temAcoes && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={rotuloDasAcoes ?? `Ações de ${nome}`}
              className="absolute top-0.5 right-0.5 grid size-7 place-items-center rounded-controle text-apagado hover:text-tinta focus-visible:text-tinta focus-visible:-outline-offset-2 data-[state=open]:text-tinta"
            >
              <Ellipsis aria-hidden className="size-4" strokeWidth={1.75} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {acoes!.map((a) => (
              <DropdownMenuItem key={a.rotulo} onSelect={a.aoEscolher}>
                {a.rotulo}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
  if (!com) return placa;
  return (
    <div className="grid gap-1">
      {placa}
      <p id={idDoChoque} className="flex items-start gap-1.5 text-apoio font-medium text-alerta">
        <CircleAlert aria-hidden className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
        {choque}
      </p>
    </div>
  );
}
