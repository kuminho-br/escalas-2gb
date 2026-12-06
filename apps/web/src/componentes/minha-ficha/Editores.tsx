import { useQueryClient } from '@tanstack/react-query';
import { Cpf, EdicaoDeEndereco, EdicaoMilitar, EmailInstitucional, Nascimento, NOME_DA_SECAO, RgFuncional, Telefone, UFS, type MinhaFicha, type SecaoDoPedido } from 'contratos';
import { cnhHabilitadas } from 'dominio';
import { useState, type ReactNode } from 'react';
import { camposDe, mensagemDe } from '@/api/cliente';
import { pedirAtualizacao, type CampoPedido } from '@/api/pedidos-da-ficha';
import { AcoesDoBloco, useTrava } from '@/componentes/AlteracoesPendentes';
import { Campo } from '@/componentes/Campo';
import { CampoDeEmailInstitucional, CampoDeTelefone } from '@/componentes/CamposDeContato';
import { Secao } from '@/componentes/militares/Secao';
import { Selecao } from '@/componentes/Selecao';
import { Checkbox } from '@/componentes/ui/checkbox';
import { Input } from '@/componentes/ui/input';
import { Label } from '@/componentes/ui/label';
import { DOMINIO_DO_EMAIL, erroDoTelefone, mascararTelefone, usuarioGravado } from '@/lib/mascaras';
import { mascararCep, mascararCpf } from '@/lib/militares';

/** Os valores que o militar já pediu e esperam a análise, por campo: a tela os mostra no lugar do que a ficha tem, avisando que esperam. */
export type Pendentes = Record<string, unknown>;

const AJUDA_PENDENTE = 'Pedido aguardando análise.';
const ENVIADO = 'Pedido enviado. Aguarde a análise de quem cuida do Pecúlio.';

/** Confere cada valor pelas mesmas regras da edição da ficha (o contrato `EdicaoMilitar`), antes de ir ao servidor; devolve a mensagem de cada campo que o contrato recusa. */
function conferir(campos: CampoPedido[]): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const c of campos) {
    const r = EdicaoMilitar.safeParse({ [c.campo]: c.valor });
    if (!r.success) for (const i of r.error.issues) erros[i.path.join('.') || c.campo] ??= i.message;
  }
  return erros;
}

/** O envio de uma seção: confere, manda só o que mudou e diz o resultado; depois, a fila do pedido é lida de novo. */
function useEnvio() {
  const queryClient = useQueryClient();
  const [aviso, setAviso] = useState<{ erro: boolean; texto: string } | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const { salvando, travar } = useTrava();
  const enviar = travar(async (campos: CampoPedido[], errosDoSite: Record<string, string> = {}, aoEnviar?: () => void) => {
    setAviso(null);
    const recusados = { ...errosDoSite, ...conferir(campos) };
    setErros(recusados);
    if (Object.keys(recusados).length) return;
    try {
      await pedirAtualizacao(campos);
      void queryClient.invalidateQueries({ queryKey: ['meu-pedido-da-ficha'] });
      aoEnviar?.();
      setAviso({ erro: false, texto: ENVIADO });
    } catch (e) {
      setErros(camposDe(e));
      setAviso({ erro: true, texto: mensagemDe(e) });
    }
  });
  return { aviso, erros, salvando, enviar };
}

/** O bloco de uma seção que o militar pode pedir: o formulário e o botão "Pedir atualização", que fica apagado enquanto nada mudou. */
function Bloco({ secao, sujo, envio, aoEnviar, children }: { secao: SecaoDoPedido; sujo: boolean; envio: ReturnType<typeof useEnvio>; aoEnviar: () => void; children: ReactNode }) {
  return (
    <Secao titulo={NOME_DA_SECAO[secao]}>
      <form onSubmit={(e) => { e.preventDefault(); aoEnviar(); }} className="grid gap-3">
        {children}
        <AcoesDoBloco salvando={envio.salvando} sujo={sujo} aviso={envio.aviso} rotulo="Pedir atualização" />
      </form>
    </Secao>
  );
}

const texto = (v: unknown, doServidor: string | null) => (typeof v === 'string' ? v : v === null ? '' : (doServidor ?? ''));

/** Identificação: o nome completo, o nome de guerra e o sexo. O posto, a função e o abono de permanência continuam do Pecúlio (só leitura). */
export function EditorDeIdentificacao({ ficha, pendentes, lerSo }: { ficha: MinhaFicha; pendentes: Pendentes; lerSo: ReactNode }) {
  const envio = useEnvio();
  const base = {
    nomeCompleto: texto(pendentes.nomeCompleto, ficha.nomeCompleto),
    nomeGuerra: texto(pendentes.nomeGuerra, ficha.nomeGuerra),
    sexo: 'sexo' in pendentes ? ((pendentes.sexo as 'M' | 'F' | null) ?? '') : (ficha.sexo ?? ''),
  };
  const [v, setV] = useState(base);
  // o que acabou de ser pedido vira a referência até a ficha voltar com o pedido
  const [enviado, setEnviado] = useState<typeof base | null>(null);
  const ref = enviado ?? base;
  const mudancas: CampoPedido[] = [];
  const nomeCompletoApagado = !v.nomeCompleto.trim() && Boolean(ref.nomeCompleto.trim());
  if (v.nomeCompleto.trim() !== ref.nomeCompleto.trim() && v.nomeCompleto.trim()) mudancas.push({ secao: 'identificacao', campo: 'nomeCompleto', valor: v.nomeCompleto.trim() });
  if (v.nomeGuerra.trim().toUpperCase() !== ref.nomeGuerra.trim().toUpperCase()) mudancas.push({ secao: 'identificacao', campo: 'nomeGuerra', valor: v.nomeGuerra.trim().toUpperCase() });
  if (v.sexo !== ref.sexo) mudancas.push({ secao: 'identificacao', campo: 'sexo', valor: v.sexo || null });
  const espera = (campo: string) => (campo in pendentes ? AJUDA_PENDENTE : undefined);
  return (
    <Bloco secao="identificacao" sujo={mudancas.length > 0} envio={envio} aoEnviar={() => void envio.enviar(mudancas, nomeCompletoApagado ? { nomeCompleto: 'Preencha este campo.' } : {}, () => setEnviado(v))}>
      {lerSo}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo id="mf-completo" rotulo="Nome completo" ajuda={espera('nomeCompleto')} erro={envio.erros.nomeCompleto}>
          <Input id="mf-completo" value={v.nomeCompleto} onChange={(e) => setV({ ...v, nomeCompleto: e.target.value })} />
        </Campo>
        <Campo id="mf-nome" rotulo="Nome de guerra" ajuda={espera('nomeGuerra')} erro={envio.erros.nomeGuerra}>
          <Input id="mf-nome" value={v.nomeGuerra} onChange={(e) => setV({ ...v, nomeGuerra: e.target.value })} />
        </Campo>
      </div>
      <div className="grid sm:grid-cols-[9rem]">
        <Campo id="mf-sexo" rotulo="Sexo" ajuda={espera('sexo')} erro={envio.erros.sexo}>
          <Selecao id="mf-sexo" value={v.sexo} onChange={(e) => setV({ ...v, sexo: e.target.value === 'M' ? 'M' : e.target.value === 'F' ? 'F' : '' })}>
            <option value="">Sem informação</option>
            <option value="M">Masculino</option>
            <option value="F">Feminino</option>
          </Selecao>
        </Campo>
      </div>
    </Bloco>
  );
}

/** Contato: o telefone e os dois e-mails (o institucional só com o usuário, o domínio fica fixo). */
export function EditorDeContato({ ficha, pendentes }: { ficha: MinhaFicha; pendentes: Pendentes }) {
  const envio = useEnvio();
  const tel = (t: string | null) => (t && erroDoTelefone(t) === null ? mascararTelefone(t) : (t ?? ''));
  const base = {
    telefone: tel(typeof pendentes.telefone === 'string' ? pendentes.telefone : 'telefone' in pendentes ? null : ficha.telefone),
    email: usuarioGravado(typeof pendentes.email === 'string' ? pendentes.email : 'email' in pendentes ? null : ficha.email),
    emailPessoal: texto(pendentes.emailPessoal, ficha.emailPessoal ?? null),
  };
  const [v, setV] = useState(base);
  const [enviado, setEnviado] = useState<typeof base | null>(null);
  const ref = enviado ?? base;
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
  const espera = (campo: string) => (campo in pendentes ? AJUDA_PENDENTE : undefined);
  const mudou = v.telefone.trim() !== ref.telefone || v.email.trim() !== ref.email || v.emailPessoal.trim() !== ref.emailPessoal;
  return (
    <Bloco secao="contato" sujo={mudou} envio={envio} aoEnviar={() => void envio.enviar(mudancas, errosDoSite, () => setEnviado(v))}>
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <Campo id="mf-telefone" rotulo="Telefone" ajuda={espera('telefone')} erro={envio.erros.telefone}>
          <CampoDeTelefone id="mf-telefone" valor={v.telefone} aoMudar={(t) => setV({ ...v, telefone: t })} />
        </Campo>
        <Campo id="mf-email" rotulo="E-mail institucional" ajuda={espera('email')} erro={envio.erros.email}>
          <CampoDeEmailInstitucional id="mf-email" valor={v.email} aoMudar={(u, erro) => { setV({ ...v, email: u }); setErroDoEmail(erro); }} />
        </Campo>
      </div>
      <div className="grid sm:grid-cols-[1fr_1fr]">
        <Campo id="mf-email-pessoal" rotulo="E-mail pessoal" ajuda={espera('emailPessoal')} erro={envio.erros.emailPessoal}>
          <Input id="mf-email-pessoal" type="email" value={v.emailPessoal} onChange={(e) => setV({ ...v, emailPessoal: e.target.value })} />
        </Campo>
      </div>
    </Bloco>
  );
}

const CAMPOS_DO_ENDERECO = ['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'] as const;
type ValoresPessoais = { dia: string; mes: string; ano: string; cpf: string; rgFuncional: string } & Record<(typeof CAMPOS_DO_ENDERECO)[number], string>;

/** Dados pessoais: nascimento (o ano é opcional), CPF, RG funcional e o endereço. */
export function EditorDeDadosPessoais({ ficha, pendentes }: { ficha: MinhaFicha; pendentes: Pendentes }) {
  const envio = useEnvio();
  const nasc = ('nascimento' in pendentes ? (pendentes.nascimento as { dia: number; mes: number; ano?: number | null } | null) : ficha.nascimento) ?? null;
  const end = ('endereco' in pendentes ? (pendentes.endereco as Record<string, string | null>) : ficha.endereco) ?? {};
  const s = (x: unknown) => (typeof x === 'string' ? x : '');
  const base: ValoresPessoais = {
    dia: nasc ? String(nasc.dia) : '', mes: nasc ? String(nasc.mes) : '', ano: nasc?.ano ? String(nasc.ano) : '',
    cpf: 'cpf' in pendentes ? s(pendentes.cpf) : (ficha.cpf ?? ''), rgFuncional: 'rgFuncional' in pendentes ? s(pendentes.rgFuncional) : (ficha.rgFuncional ?? ''),
    cep: s(end.cep), logradouro: s(end.logradouro), numero: s(end.numero), complemento: s(end.complemento), bairro: s(end.bairro), cidade: s(end.cidade), uf: s(end.uf),
  };
  const [v, setV] = useState(base);
  const [enviado, setEnviado] = useState<ValoresPessoais | null>(null);
  const ref = enviado ?? base;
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
  const mudou = (Object.keys(base) as (keyof ValoresPessoais)[]).some((k) => v[k].trim() !== ref[k].trim());
  const erroDoNascimento = envio.erros.nascimento ?? envio.erros['nascimento.dia'] ?? envio.erros['nascimento.mes'] ?? envio.erros['nascimento.ano'];
  const doEndereco = (k: string) => envio.erros[`endereco.${k}`] ?? envio.erros[k];
  const espera = (campo: string) => (campo in pendentes ? AJUDA_PENDENTE : undefined);
  return (
    <Bloco secao="dados_pessoais" sujo={mudou} envio={envio} aoEnviar={() => void envio.enviar(mudancas, errosDoSite, () => setEnviado(v))}>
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
          {espera('nascimento') && <p className="text-apoio text-apagado">{AJUDA_PENDENTE}</p>}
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
        {espera('endereco') && <p className="text-apoio text-apagado">{AJUDA_PENDENTE}</p>}
      </fieldset>
    </Bloco>
  );
}

const CATEGORIAS = ['A', 'B', 'C', 'D', 'E'] as const;

/** Habilitações: o quadro de motoristas e as categorias da CNH. A função de voluntário PJES continua do Pecúlio (só leitura). */
export function EditorDeHabilitacoes({ ficha, pendentes, lerSo }: { ficha: MinhaFicha; pendentes: Pendentes; lerSo: ReactNode }) {
  const envio = useEnvio();
  const baseMotorista = typeof pendentes.motorista === 'boolean' ? pendentes.motorista : ficha.motorista;
  const baseCnh = (Array.isArray(pendentes.cnh) ? (pendentes.cnh as string[]) : ficha.cnh).slice().sort();
  const [motorista, setMotorista] = useState(baseMotorista);
  const [cnh, setCnh] = useState<string[]>(baseCnh);
  const [enviado, setEnviado] = useState<{ motorista: boolean; cnh: string } | null>(null);
  const refMotorista = enviado ? enviado.motorista : baseMotorista;
  const refCnh = enviado ? enviado.cnh : baseCnh.join();
  const mudancas: CampoPedido[] = [];
  if (motorista !== refMotorista) mudancas.push({ secao: 'habilitacoes', campo: 'motorista', valor: motorista });
  if (cnh.slice().sort().join() !== refCnh) mudancas.push({ secao: 'habilitacoes', campo: 'cnh', valor: cnh.slice().sort() });
  const alternar = (c: string) => setCnh((a) => (a.includes(c) ? a.filter((x) => x !== c) : [...a, c]));
  const pelaHierarquia = cnhHabilitadas(cnh).filter((c) => !cnh.includes(c));
  const espera = (campo: string) => (campo in pendentes ? AJUDA_PENDENTE : undefined);
  return (
    <Bloco secao="habilitacoes" sujo={mudancas.length > 0} envio={envio} aoEnviar={() => void envio.enviar(mudancas, {}, () => setEnviado({ motorista, cnh: cnh.slice().sort().join() }))}>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={motorista} onChange={(e) => setMotorista(e.target.checked)} />
        No quadro de motoristas
      </label>
      {espera('motorista') && <p className="text-apoio text-apagado">{AJUDA_PENDENTE}</p>}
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
        {espera('cnh') && <p className="text-apoio text-apagado">{AJUDA_PENDENTE}</p>}
      </fieldset>
      {lerSo}
    </Bloco>
  );
}
