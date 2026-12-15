// Finalizar a ocorrência, ou corrigir o encerramento (6.210.2): o motivo vem primeiro e decide os campos. A Atendida pede a classificação completa; a Anulada, só o porquê.
import type { CatalogosDeOcorrencias, FinalizacaoDaOcorrencia, Ocorrencia } from 'contratos';
import { validarEncerramento } from 'dominio';
import { useId, useState } from 'react';
import { mensagemComCampo } from '@/api/cliente';
import type { Acoes } from '@/api/ocorrencias';
import { Selecao } from '@/componentes/Selecao';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Button } from '@/componentes/ui/button';
import { Input } from '@/componentes/ui/input';
import { Textarea } from '@/componentes/ui/textarea';
import { classificacaoDe, EscolherClassificacao, niveisDe, paraApi } from './EscolherClassificacao';
import { emCurso, hora as horaEscrita, horaDoCampo, horaQueJaPassou, tituloDe } from './formatos';
import { Janela } from './Janela';
import { CampoDoFormulario, Opcoes, SIM_NAO } from './Opcoes';

type Motivo = CatalogosDeOcorrencias['motivos'][number];
const PESO: Record<Motivo['contaNoMapa'], number> = { pela_natureza: 0, linha_propria: 1, nao_conta: 2 };
const descricaoDoMotivo = (m: Motivo) =>
  m.contaNoMapa === 'nao_conta'
    ? 'Registro que não devia existir. Não conta em lugar nenhum.'
    : m.contaNoMapa === 'linha_propria'
      ? 'Conta em linha própria no Mapa.'
      : `${m.exigeClassificacao ? 'A guarnição atuou. ' : ''}Conta no Mapa pela natureza.`;

/** "300", "1,5" ou "1.500", do jeito que se escreve aqui. Null se não for um número maior que zero. */
function numeroDaArea(texto: string): number | null {
  const t = texto.trim();
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t);
  return t && Number.isFinite(n) && n > 0 ? n : null;
}

export function Finalizar({ ocorrencia: o, catalogos, acoes, aoFechar }: { ocorrencia: Ocorrencia; catalogos: CatalogosDeOcorrencias; acoes: Acoes; aoFechar: () => void }) {
  const avisar = useAviso();
  const corrigindo = o.estado === 'finalizada';
  // o que já foi escrito volta: o encerramento atual, ou o de antes da reabertura
  const f = o.encerramento ?? o.encerramentoAnterior;
  // a hora de antes só vale na correção: na reaberta, a ocorrência encerra agora
  const horaGravada = corrigindo ? o.encerramento?.encerradaEm : undefined;
  const motivos = catalogos.motivos
    .filter((m) => (m.contaNoMapa === 'nao_conta' ? o.pode.anular : o.pode.encerramento))
    .sort((a, b) => PESO[a.contaNoMapa] - PESO[b.contaNoMapa] || a.nome.localeCompare(b.nome, 'pt-BR'));
  const [motivoId, setMotivoId] = useState(() => f?.motivo.id ?? motivos.find((m) => m.exigeClassificacao)?.id ?? '');
  const [classe, setClasse] = useState(() => classificacaoDe(o));
  const [abertaEm] = useState(() => new Date());
  const [hora, setHora] = useState<string | null>(null);
  const [resumo, setResumo] = useState(f && f.motivo.contaNoMapa !== 'nao_conta' ? (f.resumoFinal ?? '') : '');
  const [porque, setPorque] = useState(f?.motivo.contaNoMapa === 'nao_conta' ? (f.resumoFinal ?? '') : '');
  const [area, setArea] = useState(f?.areaAtingida?.toLocaleString('pt-BR') ?? '');
  const [unidadeDaArea, setUnidadeDaArea] = useState<'m2' | 'ha'>(f?.areaUnidade ?? 'm2');
  const [danos, setDanos] = useState(f?.danosMateriais ?? '');
  const [causa, setCausa] = useState(f?.causaProvavel ?? '');
  const [apoio, setApoio] = useState(f?.houveApoio ? 'sim' : 'nao');
  const [quais, setQuais] = useState(f?.apoioQuais ?? '');
  const [avcb, setAvcb] = useState<string>(f?.avcb ?? 'nao_se_aplica');
  const [situacao, setSituacao] = useState(f?.situacaoDoLocal ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const idDoMotivo = useId();

  const motivo = motivos.find((m) => m.id === motivoId);
  const anulada = motivo?.contaNoMapa === 'nao_conta';
  const completa = !!motivo?.exigeClassificacao;
  const { subgrupo } = niveisDe(catalogos.naturezas, classe);
  const pedeArea = completa && !!subgrupo?.pedeArea;

  async function salvar() {
    if (!motivo) return setErro('Escolha o motivo.');
    const texto = (t: string) => t.trim() || null;
    if (anulada && !porque.trim()) return setErro('Diga por que anular.');
    // a hora que não foi mexida é a que o campo mostra: a gravada, ou a de quando o formulário abriu
    const lida = hora === null ? { em: horaGravada ?? abertaEm.toISOString() } : horaQueJaPassou(hora, 'Informe a hora do encerramento, que já passou.', horaGravada);
    if (lida.recusa !== undefined) return setErro(lida.recusa);
    const encerradaEm = lida.em;
    const niveis = paraApi(classe);
    const areaAtingida = pedeArea ? numeroDaArea(area) : null;
    const falta = validarEncerramento(
      { acionadaEm: o.acionadaEm, encerradaEm, grupoId: niveis.grupoId, subgrupoId: niveis.subgrupoId, outro: niveis.outro, area: areaAtingida, areaUnidade: unidadeDaArea },
      { exigeClassificacao: completa },
      subgrupo,
    );
    if (falta.length) return setErro(falta[0]!);
    const corpo: FinalizacaoDaOcorrencia = anulada
      ? { motivoId, encerradaEm, resumoFinal: porque.trim() }
      : !completa
        ? { motivoId, encerradaEm, resumoFinal: texto(resumo) }
        : {
            motivoId, encerradaEm, ...niveis, resumoFinal: texto(resumo), danosMateriais: texto(danos), causaProvavel: texto(causa), houveApoio: apoio === 'sim', apoioQuais: apoio === 'sim' ? texto(quais) : null,
            avcb: avcb as 'sim' | 'nao' | 'nao_se_aplica', situacaoDoLocal: texto(situacao), ...(pedeArea ? { areaAtingida, areaUnidade: unidadeDaArea } : {}),
          };
    setSalvando(true);
    setErro(null);
    try {
      await acoes.finalizar(o.id, corpo);
      avisar({ texto: anulada ? 'Ocorrência anulada.' : corrigindo ? 'Encerramento salvo.' : `Ocorrência finalizada como ${motivo.nome} às ${horaEscrita(encerradaEm)}.` });
      aoFechar();
    } catch (e) {
      setErro(mensagemComCampo(e));
      setSalvando(false);
    }
  }

  return (
    <Janela
      titulo={corrigindo ? 'Corrigir encerramento' : 'Finalizar ocorrência'}
      descricao={`${tituloDe(o)}, ${o.municipio.nome}. Os campos mudam com o motivo.`}
      aoFechar={aoFechar}
      aoEnviar={() => void salvar()}
      erro={erro}
      nota={!anulada && o.empenhos.some(emCurso) ? 'As guarnições continuam marcando os horários até chegar no zero.' : undefined}
      rodape={
        <>
          <Button type="button" variant="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" variant={anulada ? 'perigoso-cheio' : 'principal'} ocupado={salvando ? 'Salvando…' : undefined}>
            {anulada ? 'Anular ocorrência' : corrigindo ? 'Salvar encerramento' : `Finalizar como ${motivo?.nome ?? '…'}`}
          </Button>
        </>
      }
    >
      <fieldset className="min-w-0">
        <legend className="mb-1.5 text-corpo font-medium">Motivo</legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(10.625rem,1fr))] gap-1.5">
          {motivos.map((m) => (
            <label key={m.id} className="relative grid cursor-pointer content-start gap-px rounded-controle border border-encaixe bg-superficie px-2.5 py-2 hover:border-tinta has-checked:border-tinta has-checked:bg-passa has-checked:ring-1 has-checked:ring-tinta has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-tinta">
              <input type="radio" name="oc-motivo" value={m.id} checked={m.id === motivoId} onChange={() => setMotivoId(m.id)} aria-labelledby={`${idDoMotivo}-${m.id}-nome`} aria-describedby={`${idDoMotivo}-${m.id}`} className="sr-only" />
              <b id={`${idDoMotivo}-${m.id}-nome`} className="font-semibold">
                {m.nome}
              </b>
              <small id={`${idDoMotivo}-${m.id}`} className="text-apoio leading-4 text-apagado">
                {descricaoDoMotivo(m)}
              </small>
            </label>
          ))}
        </div>
      </fieldset>
      {anulada ? (
        <>
          <p className="rounded-controle bg-pendencia-fundo px-3 py-2.5 text-apoio text-pendencia">A ocorrência anulada não conta no Mapa e não gera mensagem. Ela continua no Histórico, com o seu nome e a hora.</p>
          <CampoDoFormulario rotulo="Por que anular" para="oc-porque">
            <Textarea id="oc-porque" rows={2} maxLength={4000} placeholder="Registro repetido, teste, erro de digitação…" value={porque} onChange={(e) => setPorque(e.target.value)} />
          </CampoDoFormulario>
        </>
      ) : (
        motivo && (
          <>
            {completa && (
              <div className="grid gap-2.5">
                <p className="text-apoio">
                  <b>Confirme a classificação.</b> Na {motivo.nome}, a natureza, o grupo e o subgrupo são obrigatórios: é comum mudarem depois que a guarnição chega.
                </p>
                <EscolherClassificacao naturezas={catalogos.naturezas} valor={classe} aoMudar={setClasse} obrigatoria />
              </div>
            )}
            <div className="grid gap-3.5 sm:grid-cols-2">
              <CampoDoFormulario rotulo="Encerrada às" para="oc-encerrada" ajuda={corrigindo ? undefined : 'A hora de agora. Ajuste se precisar.'}>
                <Input id="oc-encerrada" type="time" value={hora ?? horaDoCampo(horaGravada ?? abertaEm)} onChange={(e) => setHora(e.target.value)} />
              </CampoDoFormulario>
              {pedeArea && (
                <CampoDoFormulario rotulo="Área atingida" para="oc-area" ajuda="Pedida nos incêndios em vegetação.">
                  <div className="flex gap-2">
                    <Input id="oc-area" inputMode="decimal" placeholder="Quanto" value={area} onChange={(e) => setArea(e.target.value)} />
                    <Selecao aria-label="Unidade da área" className="w-auto flex-none" value={unidadeDaArea} onChange={(e) => setUnidadeDaArea(e.target.value as 'm2' | 'ha')}>
                      <option value="m2">m²</option>
                      <option value="ha">hectare</option>
                    </Selecao>
                  </div>
                </CampoDoFormulario>
              )}
            </div>
            <CampoDoFormulario rotulo="Resumo final" para="oc-resumo">
              <Textarea id="oc-resumo" rows={3} maxLength={4000} placeholder="O que foi feito e como ficou" value={resumo} onChange={(e) => setResumo(e.target.value)} />
            </CampoDoFormulario>
            {completa && (
              <>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <CampoDoFormulario rotulo="Danos materiais (opcional)" para="oc-danos">
                    <Input id="oc-danos" maxLength={2000} value={danos} onChange={(e) => setDanos(e.target.value)} />
                  </CampoDoFormulario>
                  <CampoDoFormulario rotulo="Causa provável (opcional)" para="oc-causa">
                    <Input id="oc-causa" maxLength={2000} value={causa} onChange={(e) => setCausa(e.target.value)} />
                  </CampoDoFormulario>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Opcoes legenda="Houve apoio de outras instituições?" opcoes={SIM_NAO} valor={apoio} aoEscolher={setApoio} />
                  <Opcoes
                    legenda="AVCB"
                    valor={avcb}
                    aoEscolher={setAvcb}
                    opcoes={[
                      { valor: 'sim', rotulo: 'Sim' },
                      { valor: 'nao', rotulo: 'Não' },
                      { valor: 'nao_se_aplica', rotulo: 'Não se aplica' },
                    ]}
                  />
                </div>
                {apoio === 'sim' && (
                  <CampoDoFormulario rotulo="Quais instituições" para="oc-quais">
                    <Input id="oc-quais" maxLength={500} value={quais} onChange={(e) => setQuais(e.target.value)} />
                  </CampoDoFormulario>
                )}
                <CampoDoFormulario rotulo="Situação do local depois (opcional)" para="oc-local">
                  <Input id="oc-local" maxLength={2000} value={situacao} onChange={(e) => setSituacao(e.target.value)} />
                </CampoDoFormulario>
              </>
            )}
          </>
        )
      )}
    </Janela>
  );
}
