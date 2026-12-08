import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { MeuServico } from 'contratos';
import { ArrowLeft, ArrowLeftRight, Check, List, Megaphone, Search, UserRound } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { foiCancelado, mensagemDe } from '@/api/cliente';
import { consultaListaDeTroca, pedirPermuta, publicarOferta } from '@/api/permutas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { diaCurto } from '@/componentes/permutas/situacao';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Label } from '@/componentes/ui/label';
import { Textarea } from '@/componentes/ui/textarea';
import { horarioCurto } from '@/lib/proximos-servicos';
import { cn } from '@/lib/utils';
import { cor, Opcoes } from './Pecas';
import { JANELA } from './janela';

type Passo = 'caminho' | 'militar' | 'buscar' | 'lista' | 'publicar';

const SUB: Record<Passo, string> = {
  caminho: 'Dois jeitos de trocar. O motivo é sempre obrigatório, e o outro militar sempre aceita.',
  militar: 'Já combinei com um militar',
  buscar: 'Buscar quem pode trocar',
  lista: 'Quem pode trocar com este serviço',
  publicar: 'Publicar no mural',
};

/** "Ela some depois do dia do serviço, se você a retirar ou quando fechar o par." */
const QUANDO_SOME = 'Ela some depois do dia do serviço, se você a retirar ou quando fechar o par.';
const quantos = (n: number) => (n === 1 ? '1 militar que pode' : `${n} militares que podem`);
/** "Só entram serviços iguais, de mesma duração, …, e de quem não está noutra permuta." */
const soEntram = (itens: string[]) => `Só entram ${itens.slice(0, -1).join(', ')}, e ${itens.at(-1)}.`;

/**
 * A janela "Permuta" (6.140.1), com dois caminhos: já combinei com um militar (militar, serviço dele, motivo) ou buscar quem pode trocar, pela lista ou publicando no mural (6.140.2). A API só manda o que passa na conferência completa, e os
 * dois caminhos leem a mesma lista. O outro militar sempre aceita, e só depois o pedido vai ao gestor.
 */
export function JanelaPermuta({ servico, aoFechar }: { servico: MeuServico; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  const { salvando, travar } = useTrava();
  const lista = useQuery(consultaListaDeTroca(servico.alocacaoId));
  const [passo, setPasso] = useState<Passo>('caminho');
  const [militarId, setMilitarId] = useState('');
  const [escolhida, setEscolhida] = useState('');
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviadoA, setEnviadoA] = useState<string | null>(null);
  // a quantos militares a oferta publicada chegou; nulo enquanto não foi publicada
  const [publicada, setPublicada] = useState<number | null>(null);

  const servicos = lista.data?.servicos ?? [];
  const comNome = (quais: typeof servicos) => quais.map((s) => ({ ...s, quem: s.militar.nome }));
  const militares = [...new Map(servicos.map((s) => [s.militar.id, s.militar])).values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const marcado = servicos.find((s) => s.alocacaoId === escolhida);
  const destino = passo === 'militar' ? militares.find((m) => m.id === militarId)?.nome : marcado?.militar.nome;
  const pronto = !!marcado && motivo.trim().length >= 3;

  const publicar = travar(async () => {
    setErro(null);
    try {
      await publicarOferta(queryClient, { alocacaoId: servico.alocacaoId, motivo: motivo.trim() });
      setPublicada(militares.length);
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });
  const ir = (para: Passo) => {
    setPasso(para);
    setMilitarId('');
    setEscolhida('');
    setErro(null);
  };
  const enviar = travar(async (nome: string) => {
    setErro(null);
    try {
      await pedirPermuta(queryClient, { minhaAlocacao: servico.alocacaoId, alocacaoDoColega: escolhida, motivo: motivo.trim() });
      setEnviadoA(nome);
    } catch (e) {
      if (!foiCancelado(e)) setErro(mensagemDe(e));
    }
  });

  const deixa = (
    <div className="me-deixa" style={cor(servico.cor)}>
      <ArrowLeftRight aria-hidden />
      <div>
        <b>{`${diaCurto(servico.data)}, ${servico.servico} ${horarioCurto(servico.inicio, servico.fim)}`}</b>
        <br />
        <span>{`Você deixa este serviço · ${servico.guarnicao ? [servico.guarnicao, servico.funcao].filter(Boolean).join(' · ') : 'guarnição a definir'}`}</span>
      </div>
    </div>
  );
  const campoDoMotivo = (marcado || passo === 'publicar') && (
    <div className="grid gap-1.5">
      <Label htmlFor="me-motivo">Motivo (obrigatório)</Label>
      <Textarea id="me-motivo" autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={500} placeholder="Ex.: consulta médica, curso, compromisso de família." />
    </div>
  );
  const rodape = (voltarPara: Passo, comEnvio: boolean) => (
    <div className="pe">
      <Button type="button" variant="discreto" className="volta max-sm:h-11" onClick={() => ir(voltarPara)}>
        <ArrowLeft aria-hidden />
        Voltar
      </Button>
      <Button type="button" variant="discreto" className="max-sm:h-11" onClick={aoFechar}>Cancelar</Button>
      {comEnvio && (
        <Button type="button" className="max-sm:h-11" disabled={!pronto || salvando} ocupado={salvando ? 'Enviando…' : undefined} onClick={() => void enviar(destino!)}>
          {destino ? `Enviar pedido a ${destino}` : 'Enviar pedido'}
        </Button>
      )}
    </div>
  );
  const botaoPublicar = (
    <Button type="button" className="max-sm:h-11" disabled={motivo.trim().length < 3 || salvando} ocupado={salvando ? 'Enviando…' : undefined} onClick={() => void publicar()}>
      <Megaphone aria-hidden />
      Publicar
    </Button>
  );
  const sucesso = (titulo: string, texto: string) => (
    <>
      <div className="me-ok" role="status">
        <span className="selo" aria-hidden>
          <Check />
        </span>
        <b>{titulo}</b>
        <p>{texto}</p>
      </div>
      <div className="pe">
        <Button type="button" className="max-sm:h-11" autoFocus onClick={aoFechar}>Fechar</Button>
      </div>
    </>
  );
  const fechar = (
    <div className="pe">
      <Button type="button" variant="discreto" className="max-sm:h-11" onClick={aoFechar}>Fechar</Button>
    </div>
  );

  let sub: string | null;
  let corpo: ReactNode;
  if (enviadoA) {
    sub = null;
    corpo = sucesso(`Pedido enviado a ${enviadoA}`, `${enviadoA} aceita ou recusa; aceito, o pedido vai ao gestor da unidade. Você acompanha na aba Permutas.`);
  } else if (publicada !== null) {
    sub = null;
    corpo = sucesso(
      'Oferta publicada',
      `${publicada ? `Ela chegou a ${quantos(publicada)} trocar com você.` : 'Se alguém passar a poder trocar, ela chega a ele.'} Quem topar responde com um serviço dele, e você escolhe. Como o seu aceite já está dado, o pedido vai direto ao gestor.`,
    );
  } else if (!lista.data) {
    sub = lista.error ? 'Não dá para pedir permuta deste serviço agora.' : 'Procurando quem pode trocar com este serviço…';
    corpo = (
      <>
        {deixa}
        {lista.error && <p role="alert" className="text-corpo text-alerta">{mensagemDe(lista.error)}</p>}
        {fechar}
      </>
    );
  } else if (lista.data.porQueNenhum) {
    sub = passo === 'publicar' ? SUB.publicar : 'Ninguém pode trocar com este serviço agora.';
    corpo = (
      <>
        {deixa}
        <div className="me-sem">
          <b>Nenhum militar tem, neste mês, um serviço que possa trocar com este.</b>
          <span>{soEntram(lista.data.porQueNenhum)}</span>
          <span>Você pode publicar a oferta no mural: se alguém passar a poder trocar, ela chega a ele.</span>
        </div>
        {passo === 'publicar' ? (
          <>
            {campoDoMotivo}
            {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
            <div className="pe">
              <Button type="button" variant="discreto" className="max-sm:h-11" onClick={aoFechar}>Cancelar</Button>
              {botaoPublicar}
            </div>
          </>
        ) : (
          <div className="pe">
            <Button type="button" variant="discreto" className="max-sm:h-11" onClick={aoFechar}>Fechar</Button>
            <Button type="button" variant="secundario" className="max-sm:h-11" onClick={() => ir('publicar')}>
              <Megaphone aria-hidden />
              Publicar no mural
            </Button>
          </div>
        )}
      </>
    );
  } else {
    sub = SUB[passo];
    corpo = (
      <>
        {deixa}
        {passo === 'caminho' && (
          <div className="me-caminhos">
            <Caminho icone={<UserRound aria-hidden />} nome="Já combinei com um militar" aoTocar={() => ir('militar')}>
              Você escolhe o militar e o serviço dele que troca com o seu. Ele aceita no sistema, e o gestor autoriza.
            </Caminho>
            <Caminho icone={<Search aria-hidden />} nome="Buscar quem pode trocar" aoTocar={() => ir('buscar')}>
              Veja a lista de quem pode trocar com este serviço, ou publique uma oferta no mural e escolha entre as respostas.
            </Caminho>
          </div>
        )}
        {passo === 'militar' && (
          <>
            <Passos atual={!militarId ? 0 : !marcado ? 1 : 2} />
            <div className="grid gap-1.5">
              <Label htmlFor="me-militar">Militar</Label>
              <Selecao
                id="me-militar"
                value={militarId}
                onChange={(e) => {
                  setMilitarId(e.target.value);
                  setEscolhida('');
                  setErro(null);
                }}
              >
                <option value="">Escolha o militar</option>
                {militares.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </Selecao>
              <span className="me-nota">Só aparece quem tem, neste mês, um serviço que pode trocar com o seu.</span>
            </div>
            {militarId && (
              <div className="grid gap-1.5">
                <span aria-hidden className="text-corpo font-medium">Serviço dele que troca com o seu</span>
                <Opcoes nome="Serviço dele que troca com o seu" servicos={comNome(servicos.filter((s) => s.militar.id === militarId))} escolhida={escolhida} aoEscolher={setEscolhida} />
              </div>
            )}
            {campoDoMotivo}
          </>
        )}
        {passo === 'buscar' && (
          <div className="me-caminhos">
            <Caminho icone={<List aria-hidden />} nome="Ver a lista" aoTocar={() => ir('lista')}>
              {`${servicos.length === 1 ? '1 serviço pode' : `${servicos.length} serviços podem`} trocar com o seu. Você escolhe um e manda o pedido; o militar aceita ou recusa.`}
            </Caminho>
            <Caminho icone={<Megaphone aria-hidden />} nome="Publicar no mural" aoTocar={() => ir('publicar')}>
              A oferta chega a todos que podem trocar. Quem topa responde com um serviço dele, e você escolhe. O pedido vai direto ao gestor.
            </Caminho>
          </div>
        )}
        {passo === 'lista' && (
          <>
            <Opcoes nome="Quem pode trocar com este serviço" servicos={comNome(servicos)} escolhida={escolhida} aoEscolher={setEscolhida} />
            {campoDoMotivo}
          </>
        )}
        {passo === 'publicar' && (
          <>
            <p className="me-nota">{`A oferta chega a ${quantos(militares.length)} trocar com este serviço. ${QUANDO_SOME}`}</p>
            {campoDoMotivo}
          </>
        )}
        {erro && <p role="alert" className="text-corpo text-alerta">{erro}</p>}
        {passo === 'publicar' && (
          <div className="pe">
            <Button type="button" variant="discreto" className="volta max-sm:h-11" onClick={() => ir('buscar')}>
              <ArrowLeft aria-hidden />
              Voltar
            </Button>
            <Button type="button" variant="discreto" className="max-sm:h-11" onClick={aoFechar}>Cancelar</Button>
            {botaoPublicar}
          </div>
        )}
        {passo === 'militar' && rodape('caminho', true)}
        {passo === 'buscar' && rodape('caminho', false)}
        {passo === 'lista' && rodape('buscar', true)}
      </>
    );
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className={JANELA} {...(sub ? {} : { 'aria-describedby': undefined })}>
        <DialogHeader className="text-left">
          <DialogTitle>Permuta</DialogTitle>
          {sub && <DialogDescription>{sub}</DialogDescription>}
        </DialogHeader>
        {corpo}
      </DialogContent>
    </Dialog>
  );
}

function Caminho({ icone, nome, aoTocar, children }: { icone: ReactNode; nome: string; aoTocar: () => void; children: ReactNode }) {
  return (
    <button type="button" className="me-caminho" onClick={aoTocar}>
      {icone}
      <b>{nome}</b>
      <span>{children}</span>
    </button>
  );
}

const PASSOS = ['Militar', 'Serviço dele', 'Motivo'];

function Passos({ atual }: { atual: number }) {
  return (
    <ol className="me-passos" aria-label="Passos do pedido">
      {PASSOS.map((nome, i) => (
        <li key={nome} className={cn(i < atual && 'feito', i === atual && 'atual')} aria-current={i === atual ? 'step' : undefined}>
          <i aria-hidden>{i + 1}</i>
          {nome}
        </li>
      ))}
    </ol>
  );
}

