import { useQueryClient } from '@tanstack/react-query';
import { Cpf, EdicaoDeEndereco, EdicaoMilitar, EmailInstitucional, Nascimento, RgFuncional, Telefone, UFS, type MinhaFicha } from 'contratos';
import { cnhHabilitadas } from 'dominio';
import { ArrowRight, Clock } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { pedirAtualizacao, type CampoPedido } from '@/api/pedidos-da-ficha';
import { useTrava } from '@/componentes/AlteracoesPendentes';
import { Campo } from '@/componentes/Campo';
import { CampoDeEmailInstitucional, CampoDeTelefone } from '@/componentes/CamposDeContato';
import { useAviso } from '@/componentes/resposta/useAviso';
import { Selecao } from '@/componentes/Selecao';
import { Button } from '@/componentes/ui/button';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { DOMINIO_DO_EMAIL, erroDoTelefone, mascararTelefone, usuarioGravado } from '@/lib/mascaras';
import { mascararCep, mascararCpf } from '@/lib/militares';

/** Os valores que o militar já pediu e esperam a análise, por campo: o formulário os traz no lugar do que a ficha tem, avisando que esperam. */
export type Pendentes = Record<string, unknown>;

/** O que cada editor recebe da página: o que já espera (valor e estado de cada campo), quantos campos esperam, e como fechar e avisar que mudou algo. */
export type PropsDoEditor = {
  ficha: MinhaFicha;
  pendentes: Pendentes;
  /** O estado de cada campo que espera: "aguardando" ou "em análise" (a ajuda do campo diz qual). */
  esperam: Record<string, 'aguarda' | 'analise'>;
  /** Quantos campos do pedido esperam a decisão (em qualquer seção). */
  abertos: number;
  /** Fecha a edição (depois de enviar ou de descartar). */
  aoFechar: () => void;
  /** Diz à página se há o que perder (a seção foi mexida e não enviada). */
  aoMudar: (sujo: boolean) => void;
};

const frase = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Confere cada valor pelas mesmas regras da edição da ficha (o contrato `EdicaoMilitar`), antes de ir ao servidor; devolve a mensagem de cada campo que o contrato recusa. */
function conferir(campos: CampoPedido[]): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const c of campos) {
    const r = EdicaoMilitar.safeParse({ [c.campo]: c.valor });
    if (!r.success) for (const i of r.error.issues) erros[i.path.join('.') || c.campo] ??= i.message;
  }
  return erros;
}

/** O envio de uma seção: confere, manda só o que mudou, avisa o resultado e fecha a edição; depois, o pedido do militar é lido de novo. A recusa do servidor fica no campo, com a seção aberta. */
function useEnvio(abertos: number, aoFechar: () => void) {
  const queryClient = useQueryClient();
  const avisar = useAviso();
  const [erro, setErro] = useState<string | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const { salvando, travar } = useTrava();
  const enviar = travar(async (campos: CampoPedido[], errosDoSite: Record<string, string> = {}) => {
    setErro(null);
    const recusados = { ...errosDoSite, ...conferir(campos) };
    setErros(recusados);
    if (Object.keys(recusados).length) return;
    try {
      const pedido = await pedirAtualizacao(campos);
      void queryClient.invalidateQueries({ queryKey: ['meu-pedido-da-ficha'] });
      const esperam = pedido?.campos.filter((c) => c.situacao === 'pendente').length ?? 0;
      aoFechar();
      avisar({ texto: abertos > 0 ? `Pedido atualizado: agora são ${frase(esperam, 'campo', 'campos')} esperando a decisão.` : 'Pedido enviado. Aguarde a análise de quem cuida do Pecúlio.' });
    } catch (e) {
      setErros(camposDe(e));
      setErro(mensagemDe(e));
    }
  });
  return { erro, erros, salvando, enviar };
}

/** A nota de antes de enviar: sem pedido, para onde ele vai; com pedido aguardando, que o novo soma ao que já espera (um pedido só por militar). */
function NotaDoPedido({ abertos }: { abertos: number }) {
  return abertos ? (
    <p className="flex max-w-[72ch] items-start gap-2 rounded-controle bg-pendencia-fundo px-2.5 py-2 text-apoio text-pendencia">
      <Clock aria-hidden className="mt-px size-3.75 shrink-0" strokeWidth={2} />
      <span>{`Você já tem um pedido aguardando, com ${frase(abertos, 'campo', 'campos')}. O que mudar aqui entra nesse pedido. Se mudar um campo que já está em análise, quem analisa é avisado.`}</span>
    </p>
  ) : (
    <p className="flex max-w-[72ch] items-start gap-2 text-apoio text-apagado">
      <ArrowRight aria-hidden className="mt-px size-3.75 shrink-0" strokeWidth={2} />
      <span>O pedido vai para quem cuida do Pecúlio, que aprova ou recusa cada campo. O que for aprovado vale na hora.</span>
    </p>
  );
}

/**
 * O formulário de uma seção aberta para edição: os campos (`children`), a nota do pedido e as ações. "Pedir atualização" fica apagado enquanto nada mudou; "Cancelar" sem mudança fecha, e com mudança pergunta na própria seção
 * ("Descartar o que você mudou?") antes de perder o que foi digitado. `n` é quantos campos mudaram.
 */
function FormDaSecao({ envio, n, abertos, aoEnviar, aoFechar, aoMudar, children }: { envio: ReturnType<typeof useEnvio>; n: number; abertos: number; aoEnviar: () => void; aoFechar: () => void; aoMudar: (sujo: boolean) => void; children: ReactNode }) {
  const sujo = n > 0;
  useEffect(() => {
    aoMudar(sujo);
    return () => aoMudar(false);
  }, [sujo, aoMudar]);
  const [perguntando, setPerguntando] = useState(false);
  const continuar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (perguntando) continuar.current?.focus();
  }, [perguntando]);
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); aoEnviar(); }} className="grid gap-3.5">
      {children}
      <NotaDoPedido abertos={abertos} />
      {perguntando ? (
        <div role="group" aria-label="Descartar o que você mudou?" className="grid gap-2 rounded-controle bg-passa p-2.5">
          <p className="text-apoio">Descartar o que você mudou? Nada foi enviado ainda.</p>
          <div className="flex flex-wrap gap-1.5">
            <Button type="button" variant="perigoso" size="sm" className="px-2.5 text-apoio" onClick={aoFechar}>Descartar</Button>
            <Button ref={continuar} type="button" variant="discreto" size="sm" className="px-2.5 text-apoio" onClick={() => setPerguntando(false)}>Continuar editando</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
          <Button type="submit" disabled={!sujo || envio.salvando} ocupado={envio.salvando ? 'Enviando…' : undefined}>Pedir atualização</Button>
          <Button type="button" variant="discreto" disabled={envio.salvando} onClick={() => (sujo ? setPerguntando(true) : aoFechar())}>Cancelar</Button>
          <span aria-live="polite" className="text-apoio text-apagado">{sujo ? `${frase(n, 'mudança', 'mudanças')} para pedir` : 'Nada mudou ainda'}</span>
        </div>
      )}
      {envio.erro && <p role="alert" className="text-apoio font-medium text-alerta">{envio.erro}</p>}
    </form>
  );
}

/** A ajuda do campo que já espera: mudar aqui troca o valor pedido. */
const ajudaDoCampo = (esperam: PropsDoEditor['esperam'], campo: string) => (campo in esperam ? `${esperam[campo] === 'analise' ? 'Em análise' : 'Aguardando'}: mudar aqui troca o valor pedido.` : undefined);

const texto = (v: unknown, doServidor: string | null) => (typeof v === 'string' ? v : v === null ? '' : (doServidor ?? ''));

/** Identificação: o nome completo, o nome de guerra e o sexo. O posto, a função e o abono de permanência continuam do Pecúlio (só leitura, na Situação funcional). */
export function EditorDeIdentificacao({ ficha, pendentes, esperam, abertos, aoFechar, aoMudar }: PropsDoEditor) {
  const envio = useEnvio(abertos, aoFechar);
  const base = {
    nomeCompleto: texto(pendentes.nomeCompleto, ficha.nomeCompleto),
    nomeGuerra: texto(pendentes.nomeGuerra, ficha.nomeGuerra),
    sexo: 'sexo' in pendentes ? ((pendentes.sexo as 'M' | 'F' | null) ?? '') : (ficha.sexo ?? ''),
  };
  const [v, setV] = useState(base);
  const ref = base;
  const mudancas: CampoPedido[] = [];
  const nomeCompletoApagado = !v.nomeCompleto.trim() && Boolean(ref.nomeCompleto.trim());
  if (v.nomeCompleto.trim() !== ref.nomeCompleto.trim() && v.nomeCompleto.trim()) mudancas.push({ secao: 'identificacao', campo: 'nomeCompleto', valor: v.nomeCompleto.trim() });
  if (v.nomeGuerra.trim().toUpperCase() !== ref.nomeGuerra.trim().toUpperCase()) mudancas.push({ secao: 'identificacao', campo: 'nomeGuerra', valor: v.nomeGuerra.trim().toUpperCase() });
  if (v.sexo !== ref.sexo) mudancas.push({ secao: 'identificacao', campo: 'sexo', valor: v.sexo || null });
  const espera = (campo: string) => ajudaDoCampo(esperam, campo);
  return (
    <FormDaSecao envio={envio} n={mudancas.length + (nomeCompletoApagado ? 1 : 0)} abertos={abertos} aoFechar={aoFechar} aoMudar={aoMudar} aoEnviar={() => void envio.enviar(mudancas, nomeCompletoApagado ? { nomeCompleto: 'Preencha este campo.' } : {})}>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-x-5 gap-y-3.5">
        <Campo id="mf-completo" rotulo="Nome completo" ajuda={espera('nomeCompleto')} erro={envio.erros.nomeCompleto}>
          <Input id="mf-completo" value={v.nomeCompleto} onChange={(e) => setV({ ...v, nomeCompleto: e.target.value })} />
        </Campo>
        <Campo id="mf-nome" rotulo="Nome de guerra" ajuda={espera('nomeGuerra')} erro={envio.erros.nomeGuerra}>
          <Input id="mf-nome" value={v.nomeGuerra} onChange={(e) => setV({ ...v, nomeGuerra: e.target.value })} />
        </Campo>
        <Campo id="mf-sexo" rotulo="Sexo" ajuda={espera('sexo')} erro={envio.erros.sexo}>
          <Selecao id="mf-sexo" value={v.sexo} onChange={(e) => setV({ ...v, sexo: e.target.value === 'M' ? 'M' : e.target.value === 'F' ? 'F' : '' })}>
            <option value="">Sem informação</option>
            <option value="M">Masculino</option>
            <option value="F">Feminino</option>
          </Selecao>
        </Campo>
      </div>
    </FormDaSecao>
  );
}

/** Contato: o telefone e os dois e-mails (o institucional só com o usuário, o domínio fica fixo). */
export function EditorDeContato({ ficha, pendentes, esperam, abertos, aoFechar, aoMudar }: PropsDoEditor) {
  const envio = useEnvio(abertos, aoFechar);
  const tel = (t: string | null) => (t && erroDoTelefone(t) === null ? mascararTelefone(t) : (t ?? ''));
  const base = {
    telefone: tel(typeof pendentes.telefone === 'string' ? pendentes.telefone : 'telefone' in pendentes ? null : ficha.telefone),
    email: usuarioGravado(typeof pendentes.email === 'string' ? pendentes.email : 'email' in pendentes ? null : ficha.email),
    emailPessoal: texto(pendentes.emailPessoal, ficha.emailPessoal ?? null),
  };
  const [v, setV] = useState(base);
  const ref = base;
  const [erroDoEmail, setErroDoEmail] = useState<string | null>(null);
  const mudancas: CampoPedido[] = [];
  const errosDoSite: Record<string, string> = {};
  if (v.telefone.trim() !== ref.telefone) {
    const faltou = erroDoTelefone(v.telefone);
    const lido = v.telefone.trim() ? Telefone.safeParse(v.telefone.trim()) : null;
    if (faltou) errosDoSite.telefone = faltou;
    else if (lido && !lido.success) errosDoSite.telefone = lido.error.issues[0]!.message;
    else mudancas.push({ secao: 'contato', campo: 'telefone', valor: lido?.success ? lido.data : null });
  }
  if (v.email.trim() !== ref.email) {
    const lido = v.email.trim() ? EmailInstitucional.safeParse(`${v.email.trim()}${DOMINIO_DO_EMAIL}`) : null;
    if (erroDoEmail) errosDoSite.email = erroDoEmail;
    else if (lido && !lido.success) errosDoSite.email = lido.error.issues[0]!.message;
    else mudancas.push({ secao: 'contato', campo: 'email', valor: lido?.success ? lido.data : null });
  }
  if (v.emailPessoal.trim() !== ref.emailPessoal) mudancas.push({ secao: 'contato', campo: 'emailPessoal', valor: v.emailPessoal.trim() || null });
  const espera = (campo: string) => ajudaDoCampo(esperam, campo);
  const n = [v.telefone.trim() !== ref.telefone, v.email.trim() !== ref.email, v.emailPessoal.trim() !== ref.emailPessoal].filter(Boolean).length;
  return (
    <FormDaSecao envio={envio} n={n} abertos={abertos} aoFechar={aoFechar} aoMudar={aoMudar} aoEnviar={() => void envio.enviar(mudancas, errosDoSite)}>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-x-5 gap-y-3.5">
        <Campo id="mf-telefone" rotulo="Telefone" ajuda={espera('telefone')} erro={envio.erros.telefone}>
          <CampoDeTelefone id="mf-telefone" valor={v.telefone} aoMudar={(t) => setV({ ...v, telefone: t })} />
        </Campo>
        <Campo id="mf-email" rotulo="E-mail institucional" ajuda={espera('email')} erro={envio.erros.email}>
          <CampoDeEmailInstitucional id="mf-email" valor={v.email} aoMudar={(u, erro) => { setV({ ...v, email: u }); setErroDoEmail(erro); }} />
        </Campo>
        <Campo id="mf-email-pessoal" rotulo="E-mail pessoal" ajuda={espera('emailPessoal')} erro={envio.erros.emailPessoal}>
          <Input id="mf-email-pessoal" type="email" value={v.emailPessoal} onChange={(e) => setV({ ...v, emailPessoal: e.target.value })} />
        </Campo>
      </div>
    </FormDaSecao>
  );
}

const CAMPOS_DO_ENDERECO = ['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'] as const;
type ValoresPessoais = { dia: string; mes: string; ano: string; cpf: string; rgFuncional: string } & Record<(typeof CAMPOS_DO_ENDERECO)[number], string>;

/** Dados pessoais: nascimento (o ano é opcional), CPF, RG funcional e o endereço. */
export function EditorDeDadosPessoais({ ficha, pendentes, esperam, abertos, aoFechar, aoMudar }: PropsDoEditor) {
  const envio = useEnvio(abertos, aoFechar);
  const nasc = ('nascimento' in pendentes ? (pendentes.nascimento as { dia: number; mes: number; ano?: number | null } | null) : ficha.nascimento) ?? null;
  const end = ('endereco' in pendentes ? (pendentes.endereco as Record<string, string | null>) : ficha.endereco) ?? {};
  const s = (x: unknown) => (typeof x === 'string' ? x : '');
  const base: ValoresPessoais = {
    dia: nasc ? String(nasc.dia) : '', mes: nasc ? String(nasc.mes) : '', ano: nasc?.ano ? String(nasc.ano) : '',
    cpf: 'cpf' in pendentes ? s(pendentes.cpf) : (ficha.cpf ?? ''), rgFuncional: 'rgFuncional' in pendentes ? s(pendentes.rgFuncional) : (ficha.rgFuncional ?? ''),
    cep: s(end.cep), logradouro: s(end.logradouro), numero: s(end.numero), complemento: s(end.complemento), bairro: s(end.bairro), cidade: s(end.cidade), uf: s(end.uf),
  };
  const [v, setV] = useState(base);
  const ref = base;
  const mudar = (k: keyof ValoresPessoais, valor: string) => setV((a) => ({ ...a, [k]: valor }));
  const mudancas: CampoPedido[] = [];
  const errosDoSite: Record<string, string> = {};
  if (['dia', 'mes', 'ano'].some((k) => v[k as keyof ValoresPessoais].trim() !== ref[k as keyof ValoresPessoais].trim())) {
    if (v.dia.trim() || v.mes.trim() || v.ano.trim()) {
      // o ano vazio só vai (como null, para limpar) quando havia um gravado
      const ano = v.ano.trim() ? { ano: Number(v.ano) } : ref.ano.trim() ? { ano: null } : {};
      const lido = Nascimento.safeParse({ dia: Number(v.dia), mes: Number(v.mes), ...ano });
      if (lido.success) mudancas.push({ secao: 'dados_pessoais', campo: 'nascimento', valor: lido.data });
      else errosDoSite.nascimento = lido.error.issues[0]!.message;
    } else mudancas.push({ secao: 'dados_pessoais', campo: 'nascimento', valor: null });
  }
  if (v.cpf.trim() !== ref.cpf.trim()) {
    const lido = v.cpf.trim() ? Cpf.safeParse(v.cpf) : null;
    if (lido && !lido.success) errosDoSite.cpf = lido.error.issues[0]!.message;
    else mudancas.push({ secao: 'dados_pessoais', campo: 'cpf', valor: lido?.success ? lido.data : null });
  }
  if (v.rgFuncional !== ref.rgFuncional) {
    const lido = v.rgFuncional ? RgFuncional.safeParse(v.rgFuncional) : null;
    if (lido && !lido.success) errosDoSite.rgFuncional = lido.error.issues[0]!.message;
    else mudancas.push({ secao: 'dados_pessoais', campo: 'rgFuncional', valor: lido?.success ? lido.data : null });
  }
  const endereco: Record<string, string | null> = {};
  for (const k of CAMPOS_DO_ENDERECO) if (v[k].trim() !== ref[k].trim()) endereco[k] = v[k].trim() || null;
  if (Object.keys(endereco).length) {
    const lido = EdicaoDeEndereco.safeParse(endereco);
    if (lido.success) mudancas.push({ secao: 'dados_pessoais', campo: 'endereco', valor: lido.data });
    else for (const i of lido.error.issues) errosDoSite[`endereco.${i.path.join('.')}`] = i.message;
  }
  // quantos campos do pedido mudaram (o nascimento e o endereço são um campo cada, mesmo com várias partes)
  const n = [['dia', 'mes', 'ano'].some((k) => v[k as keyof ValoresPessoais].trim() !== ref[k as keyof ValoresPessoais].trim()), v.cpf.trim() !== ref.cpf.trim(), v.rgFuncional !== ref.rgFuncional, CAMPOS_DO_ENDERECO.some((k) => v[k].trim() !== ref[k].trim())].filter(Boolean).length;
  const erroDoNascimento = envio.erros.nascimento ?? envio.erros['nascimento.dia'] ?? envio.erros['nascimento.mes'] ?? envio.erros['nascimento.ano'];
  const doEndereco = (k: string) => envio.erros[`endereco.${k}`] ?? envio.erros[k];
  const espera = (campo: string) => ajudaDoCampo(esperam, campo);
  return (
    <FormDaSecao envio={envio} n={n} abertos={abertos} aoFechar={aoFechar} aoMudar={aoMudar} aoEnviar={() => void envio.enviar(mudancas, errosDoSite)}>
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <div className="grid content-start gap-3">
          <Campo id="mf-cpf" rotulo="CPF" ajuda={espera('cpf')} erro={envio.erros.cpf}>
            <Input id="mf-cpf" inputMode="numeric" value={mascararCpf(v.cpf)} onChange={(e) => mudar('cpf', e.target.value.replace(/\D/g, '').slice(0, 11))} />
          </Campo>
          <Campo id="mf-rg" rotulo="RG funcional" ajuda={espera('rgFuncional')} erro={envio.erros.rgFuncional}>
            <Input id="mf-rg" value={v.rgFuncional} maxLength={20} onChange={(e) => mudar('rgFuncional', e.target.value)} />
          </Campo>
        </div>
        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Nascimento (o ano é opcional)</legend>
          <div className="grid grid-cols-3 gap-3 sm:max-w-sm">
            {([['dia', 'Dia', 1, 31], ['mes', 'Mês', 1, 12], ['ano', 'Ano', 1900, 2100]] as const).map(([k, rotulo, min, max]) => (
              <div key={k} className="grid gap-1.5">
                <Label htmlFor={`mf-${k}`}>{rotulo}</Label>
                <Input id={`mf-${k}`} type="number" min={min} max={max} value={v[k]} aria-invalid={erroDoNascimento ? true : undefined} onChange={(e) => mudar(k, e.target.value)} />
              </div>
            ))}
          </div>
          {erroDoNascimento && <p role="alert" className="text-xs text-alerta">{erroDoNascimento}</p>}
          {espera('nascimento') && <p className="text-apoio text-apagado">{espera('nascimento')}</p>}
        </fieldset>
      </div>
      <fieldset className="grid gap-3">
        <legend className="mb-1.5 text-sm font-medium">Endereço</legend>
        <div className="grid gap-3 sm:grid-cols-[9rem_1fr_6rem]">
          <Campo id="mf-cep" rotulo="CEP" erro={doEndereco('cep')}>
            <Input id="mf-cep" inputMode="numeric" value={mascararCep(v.cep)} onChange={(e) => mudar('cep', e.target.value.replace(/\D/g, '').slice(0, 8))} />
          </Campo>
          <Campo id="mf-logradouro" rotulo="Logradouro" erro={doEndereco('logradouro')}>
            <Input id="mf-logradouro" value={v.logradouro} onChange={(e) => mudar('logradouro', e.target.value)} />
          </Campo>
          <Campo id="mf-numero" rotulo="Número" erro={doEndereco('numero')}>
            <Input id="mf-numero" value={v.numero} onChange={(e) => mudar('numero', e.target.value)} />
          </Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="mf-complemento" rotulo="Complemento" erro={doEndereco('complemento')}>
            <Input id="mf-complemento" value={v.complemento} onChange={(e) => mudar('complemento', e.target.value)} />
          </Campo>
          <Campo id="mf-bairro" rotulo="Bairro" erro={doEndereco('bairro')}>
            <Input id="mf-bairro" value={v.bairro} onChange={(e) => mudar('bairro', e.target.value)} />
          </Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
          <Campo id="mf-cidade" rotulo="Cidade" erro={doEndereco('cidade')}>
            <Input id="mf-cidade" value={v.cidade} onChange={(e) => mudar('cidade', e.target.value)} />
          </Campo>
          <Campo id="mf-uf" rotulo="UF" erro={doEndereco('uf')}>
            <Selecao id="mf-uf" value={v.uf} onChange={(e) => mudar('uf', e.target.value)}>
              <option value="">—</option>
              {UFS.map((u) => <option key={u} value={u}>{u}</option>)}
            </Selecao>
          </Campo>
        </div>
        {espera('endereco') && <p className="text-apoio text-apagado">{espera('endereco')}</p>}
      </fieldset>
    </FormDaSecao>
  );
}

/**
 * Voluntariado (6.272, item 210): o militar diz só se é voluntário PJES, para entrar ou para sair. A SP confere e, ao aprovar o "sim", preenche o número do processo; o aprovado já sai "Conferido". Não há
 * campo de processo aqui.
 */
export function EditorDoVoluntariado({ ficha, pendentes, esperam, abertos, aoFechar, aoMudar }: PropsDoEditor) {
  const envio = useEnvio(abertos, aoFechar);
  const base = typeof pendentes.voluntarioPjes === 'boolean' ? pendentes.voluntarioPjes : ficha.voluntarioPjes;
  const [voluntario, setVoluntario] = useState(base);
  const mudancas: CampoPedido[] = voluntario !== base ? [{ secao: 'voluntariado', campo: 'voluntarioPjes', valor: voluntario }] : [];
  const espera = ajudaDoCampo(esperam, 'voluntarioPjes');
  return (
    <FormDaSecao envio={envio} n={mudancas.length} abertos={abertos} aoFechar={aoFechar} aoMudar={aoMudar} aoEnviar={() => void envio.enviar(mudancas, {})}>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <Checkbox checked={voluntario} onChange={(e) => setVoluntario(e.target.checked)} />
        Sou voluntário PJES
      </label>
      <p className="text-apoio text-apagado">A SP confere e preenche o número do processo.</p>
      {espera && <p className="text-apoio text-apagado">{espera}</p>}
      {envio.erros.voluntarioPjes && <p role="alert" className="text-xs text-alerta">{envio.erros.voluntarioPjes}</p>}
    </FormDaSecao>
  );
}

const CATEGORIAS = ['A', 'B', 'C', 'D', 'E'] as const;

/** Habilitações: o quadro de motoristas e as categorias da CNH. */
export function EditorDeHabilitacoes({ ficha, pendentes, esperam, abertos, aoFechar, aoMudar }: PropsDoEditor) {
  const envio = useEnvio(abertos, aoFechar);
  const baseMotorista = typeof pendentes.motorista === 'boolean' ? pendentes.motorista : ficha.motorista;
  const baseCnh = (Array.isArray(pendentes.cnh) ? (pendentes.cnh as string[]) : ficha.cnh).slice().sort();
  const [motorista, setMotorista] = useState(baseMotorista);
  const [cnh, setCnh] = useState<string[]>(baseCnh);
  const refMotorista = baseMotorista;
  const refCnh = baseCnh.join();
  const mudancas: CampoPedido[] = [];
  if (motorista !== refMotorista) mudancas.push({ secao: 'habilitacoes', campo: 'motorista', valor: motorista });
  if (cnh.slice().sort().join() !== refCnh) mudancas.push({ secao: 'habilitacoes', campo: 'cnh', valor: cnh.slice().sort() });
  const alternar = (c: string) => setCnh((a) => (a.includes(c) ? a.filter((x) => x !== c) : [...a, c]));
  const pelaHierarquia = cnhHabilitadas(cnh).filter((c) => !cnh.includes(c));
  const espera = (campo: string) => ajudaDoCampo(esperam, campo);
  return (
    <FormDaSecao envio={envio} n={mudancas.length} abertos={abertos} aoFechar={aoFechar} aoMudar={aoMudar} aoEnviar={() => void envio.enviar(mudancas, {})}>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={motorista} onChange={(e) => setMotorista(e.target.checked)} />
        No quadro de motoristas
      </label>
      {espera('motorista') && <p className="text-apoio text-apagado">{espera('motorista')}</p>}
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Categorias da CNH</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {CATEGORIAS.map((c) => (
            <label key={c} className="flex items-center gap-2">
              <Checkbox checked={cnh.includes(c)} onChange={() => alternar(c)} />
              {c}
            </label>
          ))}
        </div>
        {pelaHierarquia.length > 0 && <p className="text-apoio text-apagado">{`Pela hierarquia: ${pelaHierarquia.join(', ')}.`}</p>}
        {envio.erros.cnh && <p role="alert" className="text-xs text-alerta">{envio.erros.cnh}</p>}
        {espera('cnh') && <p className="text-apoio text-apagado">{espera('cnh')}</p>}
      </fieldset>
    </FormDaSecao>
  );
}
