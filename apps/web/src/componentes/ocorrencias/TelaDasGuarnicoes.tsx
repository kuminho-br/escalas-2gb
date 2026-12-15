// As guarnições do dia (6.210.2): o painel que substitui a tela "Guarnições" do AppSheet. Ninguém ativa viatura nem digita chefe: tudo vem da escala.
import { useQuery } from '@tanstack/react-query';
import type { GuarnicaoDoDia } from 'contratos';
import { useState } from 'react';
import { mensagemDe } from '@/api/cliente';
import type { Eu } from '@/api/eu';
import { consultaCatalogos, useAcoes } from '@/api/ocorrencias';
import { Moldura } from '@/componentes/Moldura';
import { Espera } from '@/componentes/resposta/Espera';
import { Vazio } from '@/componentes/resposta/Vazio';
import { useAviso } from '@/componentes/resposta/useAviso';
import { BaixarGuarnicao } from './BaixarGuarnicao';
import { nomeDaGuarnicao, PainelDasGuarnicoes, ResumoDasGuarnicoes } from './GuarnicoesDoDia';
import { FaixaSemSinal } from './SemSinal';
import { AvisoDeVelho, FalhaDoServico, nomeDe, useServico } from './TelaDeOcorrencias';
import { chaveDaVolta, useTrava } from './useTrava';

export function TelaDasGuarnicoes({ eu }: { eu: Eu }) {
  const { servico, erro, velho, tentar, fila } = useServico();
  const unidades = useQuery(consultaCatalogos()).data?.unidades ?? [];
  const acoes = useAcoes();
  const avisar = useAviso();
  const [baixando, setBaixando] = useState<string | null>(null);
  const trava = useTrava();

  async function voltar(g: GuarnicaoDoDia) {
    try {
      if (await trava.gravar(chaveDaVolta(g.id), () => acoes.voltou(g.id))) avisar({ texto: `${nomeDaGuarnicao(g)} voltou ao serviço.` });
    } catch (e) {
      avisar({ texto: mensagemDe(e), erro: true });
    }
  }

  const daBaixa = servico?.guarnicoes.find((g) => g.id === baixando);
  return (
    <Moldura
      titulo="Guarnições do dia"
      ajuda="ocorrencias"
      subtitulo="Quem está em cada guarnição vem da escala, hora a hora. A situação muda com as ocorrências."
      contexto={servico && <ResumoDasGuarnicoes guarnicoes={servico.guarnicoes} />}
      aviso={fila.semSinal || fila.itens.length > 0 ? <FaixaSemSinal fila={fila} servico={servico} /> : velho ? <AvisoDeVelho texto={velho} /> : undefined}
    >
      {!servico ? (
        erro ? <FalhaDoServico erro={erro} tentar={tentar} /> : <Espera altura={420} />
      ) : servico.guarnicoes.length ? (
        <PainelDasGuarnicoes guarnicoes={servico.guarnicoes} ocorrencias={servico.ocorrencias} unidades={unidades} aoBaixar={(g) => setBaixando(g.id)} aoVoltar={(g) => void voltar(g)} voltando={(g) => trava.travada(chaveDaVolta(g.id))} />
      ) : (
        <Vazio titulo="Nenhuma guarnição para você ver agora." frase="Elas aparecem para quem está despachando, para quem está escalado nelas e para quem tem nível de acesso." />
      )}
      {daBaixa && <BaixarGuarnicao guarnicao={daBaixa} quem={nomeDe(eu)} acoes={acoes} aoFechar={() => setBaixando(null)} />}
    </Moldura>
  );
}
