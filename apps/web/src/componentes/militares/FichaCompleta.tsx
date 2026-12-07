import type { LinkProps } from '@tanstack/react-router';
import type { FichaMilitar } from 'contratos';
import { ehAdministrador, type Eu } from '@/api/eu';
import { AcessoAoSistema } from '@/componentes/militares/AcessoAoSistema';
import { ApagarMilitar } from '@/componentes/militares/ApagarMilitar';
import { Afastamentos } from '@/componentes/militares/Afastamentos';
import { AvisoDeCadastro } from '@/componentes/militares/AvisoDeCadastro';
import { Contato } from '@/componentes/militares/Contato';
import { Identificacao } from '@/componentes/militares/Identificacao';
import { ProvedorDePendencias } from '@/componentes/AlteracoesPendentes';
import { FichaDoMilitar } from '@/componentes/ficha-do-militar/FichaDoMilitar';
import { FichaPainel } from '@/componentes/ListaDetalhe';
import { Motorista } from '@/componentes/militares/Motorista';
import { Rastreio } from '@/componentes/militares/Rastreio';
import { Voluntariado } from '@/componentes/militares/Voluntariado';
import { resumoDaLotacao } from '@/lib/militares';

/**
 * A ficha do militar no Pecúlio e nas Escalas (6.130): a ficha refeita no estilo da Minha ficha. `completa`: a do Pecúlio, com Dados pessoais e Comportamento; sem ela, a das Escalas, que só traz o que serve à escala.
 * `voltarPara` e `voltarBusca` são a tela de onde a pessoa veio; `voltarRotulo` diz o nome dela no alto.
 */
export function FichaCompleta({ ficha, eu, completa, voltarPara, voltarBusca, voltarRotulo }: { ficha: FichaMilitar; eu: Eu; completa: boolean; voltarPara: LinkProps['to']; voltarBusca?: LinkProps['search']; voltarRotulo?: string }) {
  return <FichaDoMilitar ficha={ficha} eu={eu} modulo={completa ? 'peculio' : 'escalas'} voltarPara={voltarPara} voltarBusca={voltarBusca} voltarRotulo={voltarRotulo} />;
}

/**
 * A ficha na janela por cima da Grade: os blocos de sempre, em sequência, cada um com o seu "Salvar" (decisão do usuário, 06/12/2026: a janela da Grade fica como está). Sem "Voltar": a janela fecha.
 */
export function FichaEmJanela({ ficha, eu, voltarPara }: { ficha: FichaMilitar; eu: Eu; voltarPara: LinkProps['to'] }) {
  return (
    <ProvedorDePendencias>
      <FichaPainel
        titulo={<><span className="text-apagado">{ficha.posto}</span> {ficha.nomeGuerra}</>}
        complemento={<span className="font-cond text-apagado">{ficha.matricula}</span>}
        voltarPara={voltarPara}
        semVoltar
        resumo={resumoDaLotacao(ficha.rastreio)}
        aviso={ficha.pendencias.length > 0 && <AvisoDeCadastro ficha={ficha} />}
      >
        {/* key: ao trocar de militar, os formulários começam do zero; os dados entram nela para uma gravação de fora (ex.: importação) recarregar o bloco */}
        <Identificacao key={`i-${ficha.id}`} ficha={ficha} />
        <Contato key={`c-${ficha.id}`} ficha={ficha} />
        {/* a ficha da escala só traz o que serve à escala; Dados pessoais e Comportamento são da ficha do Pecúlio */}
        <Motorista key={`m-${ficha.id}`} ficha={ficha} />
        <Voluntariado key={`v-${ficha.id}`} ficha={ficha} />
        <Afastamentos key={`a-${ficha.id}`} ficha={ficha} />
        <Rastreio key={`r-${ficha.id}`} ficha={ficha} unidadeId={eu.unidade.id} />
        <AcessoAoSistema key={`s-${ficha.id}`} ficha={ficha} />
        {ehAdministrador(eu) && <ApagarMilitar key={`x-${ficha.id}`} ficha={ficha} />}
      </FichaPainel>
    </ProvedorDePendencias>
  );
}
