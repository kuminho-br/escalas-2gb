import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MSG_POSICAO_PELA_METADE, UFS, type Endereco, type EnderecoDaUnidade as Gravacao, type EnderecoDaUnidadeNaTela, type NoDaArvore, type PosicaoNoMapa } from 'contratos';
import { useState, type FormEvent } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { consultaEnderecoDaUnidade, gravarEnderecoDaUnidade, tirarEnderecoDaUnidade } from '@/api/estrutura';
import { useTravadoPor } from '@/api/travas';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { AvisoDeTrava } from '@/componentes/AvisoDeTrava';
import { Campo } from '@/componentes/Campo';
import { Espera } from '@/componentes/resposta/Espera';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog';
import { Input } from '@/componentes/ui/input';
import { mascararCep } from '@/lib/militares';

type Valores = { cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string; latitude: string; longitude: string };
const VAZIO: Valores = { cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', latitude: '', longitude: '' };
const paraValores = (e: Endereco | null, p: PosicaoNoMapa | null = null): Valores => ({
  ...(e ? { cep: e.cep ?? '', logradouro: e.logradouro ?? '', numero: e.numero ?? '', complemento: e.complemento ?? '', bairro: e.bairro ?? '', cidade: e.cidade ?? '', uf: e.uf ?? '' } : VAZIO),
  latitude: p ? String(p.latitude) : '',
  longitude: p ? String(p.longitude) : '',
});
/** A coordenada digitada (6.102.7): aceita a vírgula do teclado brasileiro e vai com ponto; vazia é null. */
const coordenada = (t: string): number | null | 'invalida' => {
  const s = t.trim().replace(',', '.');
  if (s === '') return null;
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : 'invalida';
};
const MSG_NAO_E_NUMERO = 'Use um número, como -8,283271.';
const DICA_DA_POSICAO = 'No Google Maps, toque e segure no ponto: os dois números aparecem em cima.';
const vazioComoNulo = (v: string) => (v.trim() === '' ? null : v.trim());
const umaLinha = (e: Endereco) => [[e.logradouro, e.numero].filter(Boolean).join(', '), e.bairro, [e.cidade, e.uf].filter(Boolean).join('/')].filter(Boolean).join(' · ');

/**
 * O endereço de uma unidade (6.87, na Estrutura): os sete campos, como no endereço do militar, com a máscara do CEP e a UF em lista. Sem endereço próprio, a janela diz de que unidade vem o que vale
 * ("Usando o endereço da unidade de cima (2º GB).") e oferece "Cadastrar o próprio"; sem nenhum na cadeia, avisa que o documento da permuta sai sem a cidade. Só a gestão grava; quem só lê vê o texto.
 * Junto do endereço próprio, a posição no mapa (6.102.7): latitude e longitude, as duas ou nenhuma, com a vírgula aceita.
 */
export function EnderecoDaUnidade({ no, aoFechar }: { no: NoDaArvore; aoFechar: () => void }) {
  const queryClient = useQueryClient();
  // travado por uma unidade de cima (6.98.2): o endereço só se lê
  const travado = useTravadoPor(no.id, 'endereco') !== null;
  const podeEditar = no.podeEditar && !travado;
  const dados = useQuery(consultaEnderecoDaUnidade(no.id));
  const { salvando, travar } = useTrava();
  const [editando, setEditando] = useState(false);
  const [v, setV] = useState<Valores>(VAZIO);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const d = dados.data;
  const mudar = (k: keyof Valores, valor: string) => setV((antes) => ({ ...antes, [k]: valor }));
  // com endereço próprio a janela já abre no formulário; sem ele, só depois de "Cadastrar o próprio"
  const mostrandoForm = editando || (d?.proprio ?? null) !== null;
  const aoTerminar = (resposta: EnderecoDaUnidadeNaTela) => {
    queryClient.setQueryData(consultaEnderecoDaUnidade(no.id).queryKey, resposta);
    void queryClient.invalidateQueries({ queryKey: ['estrutura', 'endereco'] });
  };

  const iniciar = () => {
    setV(paraValores(d?.proprio ?? null, d?.posicao ?? null));
    setEditando(true);
  };
  const salvar = travar(async () => {
    setCampos({});
    setErro(null);
    // a posição no mapa (6.102.7): as duas ou nenhuma, conferidas antes de ir à API
    const latitude = coordenada(v.latitude);
    const longitude = coordenada(v.longitude);
    const naPosicao: Record<string, string> = {};
    if (latitude === 'invalida') naPosicao.latitude = MSG_NAO_E_NUMERO;
    if (longitude === 'invalida') naPosicao.longitude = MSG_NAO_E_NUMERO;
    if (!Object.keys(naPosicao).length && (latitude === null) !== (longitude === null)) naPosicao[latitude === null ? 'latitude' : 'longitude'] = MSG_POSICAO_PELA_METADE;
    if (Object.keys(naPosicao).length || latitude === 'invalida' || longitude === 'invalida') {
      setCampos(naPosicao);
      return;
    }
    try {
      const resposta = await gravarEnderecoDaUnidade(no.id, {
        cep: vazioComoNulo(v.cep), logradouro: vazioComoNulo(v.logradouro), numero: vazioComoNulo(v.numero), complemento: vazioComoNulo(v.complemento), bairro: vazioComoNulo(v.bairro), cidade: v.cidade, uf: v.uf as Gravacao['uf'],
        latitude, longitude,
      });
      aoTerminar(resposta);
      aoFechar();
    } catch (e) {
      setCampos(camposDe(e));
      setErro(Object.keys(camposDe(e)).length ? null : mensagemDe(e));
    }
  });
  const tirar = travar(async () => {
    setErro(null);
    try {
      aoTerminar(await tirarEnderecoDaUnidade(no.id));
      setEditando(false);
      aoFechar();
    } catch (e) {
      setErro(mensagemDe(e));
    }
  });

  // ao abrir já com endereço próprio, os campos vêm preenchidos (uma vez: a partir daí a pessoa edita)
  const [preenchido, setPreenchido] = useState(false);
  if (d?.proprio && !preenchido && !editando) {
    setPreenchido(true);
    setV(paraValores(d.proprio, d.posicao ?? null));
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Endereço da {no.sigla}</DialogTitle>
          <DialogDescription>A cidade do endereço sai no documento da permuta.</DialogDescription>
        </DialogHeader>
        <AvisoDeTrava assunto="endereco" unidadeId={no.id} />
        {dados.isPending && <Espera />}
        {dados.error && <p role="alert" className="text-alerta">{mensagemDe(dados.error)}</p>}
        {d && !mostrandoForm && (
          <div className="grid gap-3">
            {d.emVigor && d.daUnidade ? (
              <>
                <p className="font-medium">{`Usando o endereço da unidade de cima (${d.daUnidade.sigla}).`}</p>
                <p className="text-corpo text-apagado">{umaLinha(d.emVigor)}</p>
              </>
            ) : (
              <p className="font-medium">Nenhum endereço cadastrado. O documento da permuta sai sem a cidade.</p>
            )}
            {podeEditar && <div><Button type="button" variant="secundario" onClick={iniciar}>Cadastrar o próprio</Button></div>}
          </div>
        )}
        {d && mostrandoForm && (
          <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); void salvar(); }} className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-[9rem_1fr_6rem]">
              <Campo id="eu-cep" rotulo="CEP" erro={campos.cep}><Input id="eu-cep" inputMode="numeric" autoFocus={editando} value={mascararCep(v.cep)} onChange={(e) => mudar('cep', e.target.value.replace(/\D/g, '').slice(0, 8))} /></Campo>
              <Campo id="eu-logradouro" rotulo="Logradouro" erro={campos.logradouro}><Input id="eu-logradouro" value={v.logradouro} onChange={(e) => mudar('logradouro', e.target.value)} /></Campo>
              <Campo id="eu-numero" rotulo="Número" erro={campos.numero}><Input id="eu-numero" value={v.numero} onChange={(e) => mudar('numero', e.target.value)} /></Campo>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo id="eu-complemento" rotulo="Complemento" erro={campos.complemento}><Input id="eu-complemento" value={v.complemento} onChange={(e) => mudar('complemento', e.target.value)} /></Campo>
              <Campo id="eu-bairro" rotulo="Bairro" erro={campos.bairro}><Input id="eu-bairro" value={v.bairro} onChange={(e) => mudar('bairro', e.target.value)} /></Campo>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
              <Campo id="eu-cidade" rotulo="Cidade" erro={campos.cidade}><Input id="eu-cidade" value={v.cidade} onChange={(e) => mudar('cidade', e.target.value)} required /></Campo>
              <Campo id="eu-uf" rotulo="UF" erro={campos.uf}>
                <Selecao id="eu-uf" value={v.uf} onChange={(e) => mudar('uf', e.target.value)} required>
                  <option value="">—</option>
                  {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
                </Selecao>
              </Campo>
            </div>
            <div className="grid gap-1.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo id="eu-latitude" rotulo="Latitude" erro={campos.latitude}><Input id="eu-latitude" inputMode="decimal" aria-describedby="eu-posicao-dica" value={v.latitude} onChange={(e) => mudar('latitude', e.target.value)} /></Campo>
                <Campo id="eu-longitude" rotulo="Longitude" erro={campos.longitude}><Input id="eu-longitude" inputMode="decimal" aria-describedby="eu-posicao-dica" value={v.longitude} onChange={(e) => mudar('longitude', e.target.value)} /></Campo>
              </div>
              <p id="eu-posicao-dica" className="text-apoio text-apagado">{DICA_DA_POSICAO}</p>
            </div>
            {erro && <p role="alert" className="text-sm text-alerta">{erro}</p>}
            <DialogFooter className="gap-2 sm:justify-between">
              {d.proprio ? <Button type="button" variant="discreto" disabled={salvando} onClick={() => void tirar()}>Voltar a usar o da unidade de cima</Button> : <span />}
              <span className="flex gap-2">
                <Button type="button" variant="discreto" onClick={aoFechar}>Cancelar</Button>
                <Button type="submit" disabled={salvando || !podeEditar}>Salvar endereço</Button>
              </span>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
