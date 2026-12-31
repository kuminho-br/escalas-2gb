import { useQuery } from '@tanstack/react-query';
import type { Endereco } from 'contratos';
import { MapPin } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { consultaRodape, consultaSaude, consultaUnidadesNoMapa } from '@/api/inicio';
import type { Eu } from '@/api/eu';
import { ChaveDoRodape } from '@/componentes/configuracoes/SomEVibracao';
import { MarcaNexus } from '@/componentes/marca/Nexus';
import { FaixaRefletiva } from '@/componentes/FaixaRefletiva';
import { ATRASO_DA_CHEGADA, atrasoDaChegada, type Chegada } from '@/componentes/inicio/chegada';
import { useSair } from '@/componentes/useSair';
import { mascararCep } from '@/lib/militares';
import { nomeDoPapel, papelNaUnidade } from '@/lib/papeis';
import { MODULOS } from '@/lib/modulos';
import { cn } from '@/lib/utils';
import { MapaDasUnidades } from './MapaDasUnidades';
import { textoDaVersao } from '@/lib/versao';

const EMERGENCIAS = [['193', 'Bombeiros'], ['192', 'SAMU'], ['190', 'Polícia Militar'], ['199', 'Defesa Civil']] as const;

/** O endereço em até duas linhas, sem os campos vazios. */
function linhasDoEndereco(e: Endereco): string[] {
  const rua = [e.logradouro, e.numero, e.complemento, e.bairro].filter(Boolean).join(', ');
  const cidade = [[e.cidade, e.uf].filter(Boolean).join('/'), e.cep ? `CEP ${mascararCep(e.cep)}` : ''].filter(Boolean).join(', ');
  return [rua, cidade].filter(Boolean);
}

/**
 * O rodapé da tela inicial (6.102.1): a faixa refletiva, a unidade de trabalho com o endereço que vale para ela, os telefones de emergência, a situação do
 * sistema com a versão no ar, e quem entrou, com o Sair. "Ver no mapa" (6.102.7) aparece só se alguma unidade tem posição, e abre "As unidades no mapa".
 */
export function RodapeDaInicial({ eu, chegada }: { eu: Eu; chegada?: Chegada }) {
  const emergencia = useId();
  const sistema = useId();
  const rodape = useQuery(consultaRodape(eu.unidade.id)).data;
  const saude = useQuery(consultaSaude);
  const { sair, erroSair } = useSair();
  // uma resposta sem a lista (a de um teste, ou a de uma API antiga) só esconde o "Ver no mapa": o rodapé não derruba a tela inicial
  const noMapa = useQuery(consultaUnidadesNoMapa(eu.unidade.id)).data;
  const temMapa = Array.isArray(noMapa?.unidades) && noMapa.unidades.length > 0;
  const [mapaAberto, setMapaAberto] = useState(false);
  const verNoMapa = useRef<HTMLButtonElement>(null);
  const linhas = rodape?.endereco ? linhasDoEndereco(rodape.endereco) : [];
  const situacao = saude.isPending ? { texto: 'Verificando o sistema', luz: 'bg-encaixe' } : saude.isError || !saude.data?.ok ? { texto: 'Instabilidade', luz: 'bg-falta' } : { texto: 'Tudo funcionando', luz: 'bg-ok' };
  const nivel = papelNaUnidade(eu);
  const quem = [nivel ? nomeDoPapel(nivel) : null, eu.unidade.caminho.at(-1)].filter(Boolean).join(', ');
  const titulo = 'font-cond text-corpo font-semibold text-apagado';
  return (
    <footer data-rodape-da-inicial data-chegada={chegada} style={atrasoDaChegada(ATRASO_DA_CHEGADA.resto, chegada)} className="cartao-da-chegada grid gap-5 pb-4">
      <FaixaRefletiva modo="cheia" tamanho="fina" />
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 items-start gap-3.5">
          <img src="/brasao-cbmpe.png" alt="" className="w-11 flex-none" />
          <div className="grid min-w-0 gap-1">
            {/* 9.3: o brasão fala da unidade e da Corporação; o Nexus assina na linha de baixo */}
            {rodape && <b className="font-cond text-nome font-semibold">{rodape.nome}</b>}
            <p className="text-apoio text-apagado">Corpo de Bombeiros Militar de Pernambuco</p>
            {linhas.length > 0 && (
              <address className="text-apoio break-words text-apagado not-italic">
                {linhas.map((l, i) => (
                  <span key={l} className="block">
                    {l}
                    {i === linhas.length - 1 && rodape?.daUnidade ? ` (de ${rodape.daUnidade})` : ''}
                  </span>
                ))}
              </address>
            )}
            {temMapa && (
              <button ref={verNoMapa} type="button" onClick={() => setMapaAberto(true)} className="inline-flex min-h-11 items-center gap-1.5 justify-self-start text-apoio text-apagado underline underline-offset-4 hover:text-tinta md:min-h-0 md:pt-1">
                <MapPin aria-hidden className="size-4 flex-none" strokeWidth={1.75} />
                Ver no mapa
              </button>
            )}
          </div>
        </div>
        <section aria-labelledby={emergencia} className="grid min-w-0 content-start gap-2">
          <h2 id={emergencia} className={titulo}>Telefones de emergência</h2>
          <ul className="grid grid-cols-4 gap-2">
            {EMERGENCIAS.map(([numero, nome]) => (
              <li key={numero} className="min-w-0">
                <a href={`tel:${numero}`} className="grid min-h-11 content-start gap-0.5 rounded-controle hover:bg-passa">
                  <b className={cn('font-numero text-placa font-bold tabular-nums', numero === '193' ? 'text-alerta' : 'text-tinta')}>{numero}</b>
                  <span className="text-apoio text-apagado">{nome}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby={sistema} className="grid min-w-0 content-start gap-2">
          <h2 id={sistema} className={titulo}>O sistema</h2>
          <p className="flex items-center gap-2 text-apoio">
            <span aria-hidden data-luz className={cn('size-2 flex-none rounded-full', situacao.luz)} />
            {situacao.texto}
          </p>
          <p className="text-apoio text-apagado">{textoDaVersao(__VERSAO__)}</p>
          {/* a chave "Som e vibração" (6.102.9): a mesma das Preferências, na conta */}
          <div><ChaveDoRodape /></div>
        </section>
      </div>
      <div className="grid gap-2 border-t border-linha pt-3">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <MarcaNexus fundo="tema" tamanho={20} mostrarNome />
          <span className="text-apoio text-apagado">Sistema Integrado de Gestão do CBMPE</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="text-apoio text-apagado">{`Você entrou como ${eu.militar.postoGrad} ${eu.militar.nomeGuerra} (${quem}).`}</p>
          <button type="button" onClick={() => void sair()} className="inline-flex min-h-[var(--altura-controle)] items-center rounded-xs text-apoio font-medium text-apagado underline underline-offset-4 hover:text-tinta">
            Sair
          </button>
          {erroSair && <p role="alert" className="w-full text-apoio text-alerta">{erroSair}</p>}
        </div>
      </div>
      {mapaAberto && temMapa && noMapa && <MapaDasUnidades dados={noMapa} suaId={eu.unidade.id} caminho={eu.unidade.caminho} veArvore={!!MODULOS.find((m) => m.id === 'estrutura')?.ve(eu)} aoFechar={() => setMapaAberto(false)} voltarFoco={() => verNoMapa.current?.focus()} />}
    </footer>
  );
}
