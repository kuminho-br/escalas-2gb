import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { FichaMilitar } from 'contratos';
import { useState } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { atualizarMilitares, conferirVoluntariado, consultaVoluntariadoDoMilitar, editarMilitar } from '@/api/militares';
import { AcoesDoBloco, useSincronizar, usePendencia, useTrava } from '@/componentes/AlteracoesPendentes';
import { Campo } from '@/componentes/Campo';
import { CampoDeMes } from '@/componentes/CampoDeMes';
import { Espera } from '@/componentes/resposta/Espera';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { CalendarioDoVoluntariado } from '@/componentes/voluntariado/CalendarioDoVoluntariado';
import { mesAtual } from '@/lib/meses';
import { alteracoesDoVoluntariado, processoNormalizado, type ValoresVoluntariado } from './alteracoes';
import { CadeadoDaSecao } from '@/componentes/ficha-do-militar/CadeadoDaSecao';
import { PedidoNoCampo } from '@/componentes/ficha-do-militar/PedidoNoCampo';
import type { PedidoDaSecao } from '@/componentes/ficha-do-militar/SecaoDaFicha';
import { dataBr, DonoDoBloco, Secao } from './Secao';

/** O limite do número do processo (o mesmo da API). */
const LIMITE_DO_PROCESSO = 60;

/**
 * A seção Voluntariado da ficha (6.115): a caixa "Voluntariado PJES", o número do processo, o "Conferido" e o calendário do voluntariado do mês escolhido (só para ler).
 * A caixa e o processo são de quem cuida do Pecúlio e se salvam juntos; o "Conferido" (o controle temporário de quem cuida do Pecúlio) grava na hora. Mudar a caixa ou o processo
 * desmarca o "Conferido": por isso ele espera enquanto há mudança sem salvar, e depois de salvar a ficha volta já sem a marca.
 */
export function Voluntariado({ ficha, pedido }: { ficha: FichaMilitar; /** 6.272: o pedido do militar (sim ou não); a SP o aprova aqui, escrevendo o processo */ pedido?: PedidoDaSecao }) {
  const queryClient = useQueryClient();
  const v = ficha.voluntariado;
  const peculio = ficha.podeEditar.peculio;
  const [pjes, setPjes] = useState(v.pjes);
  const [processo, setProcesso] = useState(v.processo ?? '');
  const [aviso, setAviso] = useState<{ erro: boolean; texto: string } | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const doServidor: ValoresVoluntariado = { voluntarioPjes: v.pjes, processo: v.processo };
  // o último gravado (começa com o que veio do servidor): o que difere dele é alteração pendente
  const [salvo, setSalvo] = useState<ValoresVoluntariado>(doServidor);
  const atual: ValoresVoluntariado = { voluntarioPjes: pjes, processo: processoNormalizado(processo) };
  const alteracoes = alteracoesDoVoluntariado(salvo, atual);
  const sujo = Object.keys(alteracoes).length > 0;
  usePendencia('voluntariado-pjes', sujo);
  useSincronizar(JSON.stringify(doServidor), sujo, () => {
    setPjes(v.pjes);
    setProcesso(v.processo ?? '');
    setSalvo(doServidor);
  });

  const { salvando, travar } = useTrava();
  const salvar = travar(async () => {
    setAviso(null);
    setCampos({});
    if (!sujo) return;
    try {
      const nova = await editarMilitar(ficha.id, alteracoes);
      // o que foi enviado vira o novo "salvo": uma edição feita durante a gravação continua pendente
      setSalvo(atual);
      queryClient.setQueryData(['militar', ficha.id], nova);
      atualizarMilitares(queryClient, ficha.id);
      setAviso({ erro: false, texto: 'Alterações salvas.' });
    } catch (err) {
      setCampos(camposDe(err));
      setAviso({ erro: true, texto: mensagemDe(err) });
    }
  });

  // o "Conferido" grava na hora e a ficha que o servidor devolve já vem com quem e quando
  const [avisoDoConferido, setAvisoDoConferido] = useState<string | null>(null);
  const { salvando: conferindo, travar: travarConferido } = useTrava();
  const conferir = travarConferido(async (marcar: boolean) => {
    setAvisoDoConferido(null);
    try {
      const nova = await conferirVoluntariado(ficha.id, marcar);
      queryClient.setQueryData(['militar', ficha.id], nova);
      atualizarMilitares(queryClient, ficha.id);
    } catch (err) {
      setAvisoDoConferido(mensagemDe(err));
    }
  });
  const dica = !peculio ? 'Quem confere é quem cuida do Pecúlio.' : sujo ? 'Salve as alterações antes de conferir.' : null;
  const quemConferiu = v.conferido && v.conferidoEm ? (v.conferidoPor ? `Conferido por ${v.conferidoPor} em ${dataBr(v.conferidoEm)}` : `Conferido em ${dataBr(v.conferidoEm)}`) : null;

  // o calendário do mês escolhido: só leitura, um pedido por mês
  const [mes, setMes] = useState(mesAtual());
  const calendario = useQuery(consultaVoluntariadoDoMilitar(ficha.id, mes));

  return (
    <Secao titulo="Voluntariado" acoes={!peculio ? <CadeadoDaSecao quem="o Pecúlio" /> : undefined}>
      {!peculio && <DonoDoBloco />}
      {/* o pedido do militar fica fora do formulário da seção: ele tem formulários próprios (a recusa e o processo), e um dentro do outro enviaria os dois juntos */}
      {pedido?.campos.get('voluntarioPjes') && (
        <div data-campo-da-ficha="voluntarioPjes" className="grid justify-items-start gap-1 rounded-controle">
          <PedidoNoCampo campo={pedido.campos.get('voluntarioPjes')!} militarId={ficha.id} podeDecidir={pedido.podeDecidir} souEu={pedido.souEu} />
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void salvar(); }} className="grid gap-3">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={pjes} disabled={!peculio} onChange={(e) => setPjes(e.target.checked)} />
          Voluntariado PJES
        </label>
        <div className="grid sm:grid-cols-[20rem]">
          <Campo id="vf-processo" rotulo="Número do processo" erro={campos.voluntarioPjesProcesso}>
            <Input id="vf-processo" value={processo} maxLength={LIMITE_DO_PROCESSO} disabled={!peculio} onChange={(e) => setProcesso(e.target.value)} />
          </Campo>
          {/* 6.295 (item 256): quem saiu mantém o processo de entrada; aqui fica o dia da saída (só enquanto a caixa registrada é "não") */}
          {!v.pjes && v.saiuEm && <p data-saiu-em className="mt-1 text-apoio text-apagado">Saiu em {dataBr(v.saiuEm)}</p>}
        </div>
        <AcoesDoBloco salvando={salvando} sujo={sujo} aviso={aviso} rotulo="Salvar voluntariado" />
      </form>

      <div className="mt-4 grid gap-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={v.conferido} disabled={!peculio || sujo || conferindo} onChange={(e) => void conferir(e.target.checked)} />
            Conferido
          </label>
          {quemConferiu && <p className="text-apoio text-apagado">{quemConferiu}</p>}
        </div>
        {dica && <p className="text-apoio text-apagado">{dica}</p>}
        {avisoDoConferido && <p role="alert" className="text-sm text-alerta">{avisoDoConferido}</p>}
      </div>

      <div className="mt-4 grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="vf-mes">Mês do voluntariado</Label>
          <CampoDeMes id="vf-mes" valor={mes} aoMudar={setMes} />
        </div>
        {calendario.isPending && <Espera />}
        {calendario.error && <p role="alert" className="text-sm text-alerta">{mensagemDe(calendario.error)}</p>}
        {calendario.data && (
          <>
            {calendario.data.faixas.length === 0 && <p className="text-sm text-apagado">Nenhum dia marcado neste mês.</p>}
            <CalendarioDoVoluntariado
              key={mes}
              militar={{ posto: ficha.posto, nomeGuerra: ficha.nomeGuerra, equipe: ficha.equipe, jornada: ficha.jornada ?? 'adm', voluntarioPjes: v.pjes }}
              mes={mes}
              dados={calendario.data}
              aoSalvar={async () => undefined}
              soLeitura
              naFicha
            />
          </>
        )}
      </div>
    </Secao>
  );
}
