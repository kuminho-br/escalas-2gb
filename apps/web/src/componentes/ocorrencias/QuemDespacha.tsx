import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { mensagemDe } from '@/api/cliente';
import { consultaParaTrazer } from '@/api/consulta';
import { consultaDespacho } from '@/api/ocorrencias-cadastros';
import { CONTA, QUADRO, Recusa, TITULO_DO_QUADRO, useGravarCadastro } from '@/componentes/ocorrencias/comum';
import { Espera } from '@/componentes/resposta/Espera';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';

const DE_RECIFE = (opcoes: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', ...opcoes });
const HORA = DE_RECIFE({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const DIA = DE_RECIFE({ day: '2-digit', month: '2-digit', year: 'numeric' });
/** "08:00" → "08h"; "08:30" → "08h30". */
const curta = (h: string) => `${h.slice(0, 2)}h${h.slice(3, 5) === '00' ? '' : h.slice(3, 5)}`;

function Quadro({ titulo, explicacao, acao, children }: { titulo: ReactNode; explicacao: ReactNode; acao?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={QUADRO}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className={TITULO_DO_QUADRO}>{titulo}</h2>
        {acao}
      </div>
      <p className="text-apoio text-apagado">{explicacao}</p>
      {children}
    </section>
  );
}
function Pessoa({ nome, linhas, acao }: { nome: string; linhas: (string | null)[]; acao?: ReactNode }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 border-t border-linha py-2">
      <b className="col-start-1 font-cond text-nome font-semibold">{nome}</b>
      {linhas.filter(Boolean).map((l, i) => <span key={i} className={i ? 'col-start-1 text-apoio text-apagado' : 'col-start-1 text-apoio'}>{l}</span>)}
      {acao && <span className="col-start-2 row-start-1 row-end-4">{acao}</span>}
    </li>
  );
}
const Ninguem = ({ frase }: { frase: string }) => <li className="border-t border-linha py-2 text-apoio text-apagado">{frase}</li>;

/** A busca do militar a habilitar: a mesma busca da Consulta (com menos de 3 letras não há o que buscar). */
function Buscar({ unidadeId, aoEscolher, aoFechar }: { unidadeId: string; aoEscolher: (militarId: string) => void; aoFechar: () => void }) {
  const [texto, setTexto] = useState('');
  const busca = useQuery({ ...consultaParaTrazer(texto.trim(), unidadeId), enabled: texto.trim().length >= 3 });
  return (
    <div className="grid gap-2 rounded-controle border border-dashed border-encaixe bg-passa p-2">
      <div className="grid gap-1">
        <Label htmlFor="despachante-busca">Militar</Label>
        <Input id="despachante-busca" autoFocus autoComplete="off" value={texto} placeholder="Nome ou matrícula" onChange={(e) => setTexto(e.target.value)} />
      </div>
      {busca.error && <p role="alert" className="text-sm text-alerta">{mensagemDe(busca.error)}</p>}
      {busca.data && (
        <ul className="grid gap-1">
          {busca.data.militares.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => aoEscolher(m.id)} className="min-h-11 w-full rounded-controle border border-linha bg-superficie px-2 py-1 text-left text-corpo hover:border-tinta">
                {m.postoGrad} <b>{m.nomeGuerra}</b>, {m.matricula}{m.lotacao ? `, ${m.lotacao}` : ''}
              </button>
            </li>
          ))}
          {busca.data.militares.length === 0 && <li className="text-apoio text-apagado">Ninguém encontrado.</li>}
        </ul>
      )}
      <Button type="button" variant="discreto" size="sm" className="justify-self-start" onClick={aoFechar}>Cancelar</Button>
    </div>
  );
}

/** "Quem despacha" (6.210.1): os três caminhos, que se somam. Só a lista de habilitados se altera aqui, pelo gestor. */
export function QuemDespacha({ unidadeId }: { unidadeId: string }) {
  const dados = useQuery(consultaDespacho(unidadeId));
  const { gravar, erro, gravando } = useGravarCadastro();
  const [buscando, setBuscando] = useState(false);
  if (dados.isPending) return <Espera />;
  if (dados.error) return <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>;
  const d = dados.data;
  const caminho = `/api/unidades/${unidadeId}/ocorrencias/despachantes`;

  return (
    <div className="grid gap-4">
      <Recusa texto={erro} />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Quadro titulo="Pela escala, agora" explicacao={'Quem está numa função com a marca "despacha ocorrências".'}>
          <ul>
            {d.pelaEscala.map((x) => <Pessoa key={`${x.militarId}|${x.funcao}`} nome={x.nome} linhas={[`${x.funcao}, ${x.unidadeSigla}`, `das ${curta(x.inicio)} às ${curta(x.fim)}`]} />)}
            {d.pelaEscala.length === 0 && <Ninguem frase="Ninguém escalado nessa função agora." />}
          </ul>
        </Quadro>
        <Quadro titulo="Assumiram neste serviço" explicacao={'Militar de serviço que apertou "Assumir o despacho". Vale até as 08h.'}>
          <ul>
            {d.assumiram.map((x) => <Pessoa key={x.militarId} nome={x.nome} linhas={[[x.fazendo, x.unidadeSigla].filter(Boolean).join(', '), `assumiu às ${HORA.format(new Date(x.assumidoEm)).replace(':', 'h')}`]} />)}
            {d.assumiram.length === 0 && <Ninguem frase="Ninguém assumiu neste serviço." />}
          </ul>
        </Quadro>
        <Quadro
          titulo={<>Habilitados <span className={CONTA}>{d.habilitados.length}</span></>}
          explicacao={`Despacham a qualquer hora, mesmo fora da escala. ${d.podeEditar ? 'A lista é sua.' : 'Só o gestor altera.'}`}
          acao={d.podeEditar && !buscando ? <Button type="button" variant="secundario" size="sm" className="max-sm:min-h-11" onClick={() => setBuscando(true)}><Plus aria-hidden />Habilitar militar</Button> : undefined}
        >
          {buscando && <Buscar unidadeId={unidadeId} aoFechar={() => setBuscando(false)} aoEscolher={(militarId) => void gravar('POST', caminho, { militarId }).then((ok) => ok && setBuscando(false))} />}
          <ul>
            {d.habilitados.map((h) => (
              <Pessoa
                key={h.id}
                nome={h.nome}
                linhas={[h.matricula, h.incluidoPor ? `incluído por ${h.incluidoPor} em ${DIA.format(new Date(h.incluidoEm))}` : `incluído em ${DIA.format(new Date(h.incluidoEm))}`]}
                acao={d.podeEditar ? <Button type="button" variant="discreto" size="sm" className="max-sm:min-h-11" disabled={gravando} aria-label={`Tirar ${h.nome}`} onClick={() => void gravar('DELETE', `${caminho}/${h.id}`)}>Tirar</Button> : undefined}
              />
            ))}
            {d.habilitados.length === 0 && <Ninguem frase="Nenhum militar habilitado." />}
          </ul>
        </Quadro>
      </div>
    </div>
  );
}
