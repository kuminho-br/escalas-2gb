import type { FichaMilitar, SecaoDoPedido } from 'contratos';

/** O valor que a ficha tem agora para um campo do pedido, no formato do pedido (para escrever o registrado e o pedido do mesmo jeito). */
export function valorDaFichaDoMilitar(f: FichaMilitar, campo: string): unknown {
  switch (campo) {
    case 'nomeCompleto': return f.nomeCompleto;
    case 'nomeGuerra': return f.nomeGuerra;
    case 'sexo': return f.sexo;
    case 'telefone': return f.telefone;
    case 'email': return f.email;
    case 'emailPessoal': return f.emailPessoal ?? null;
    case 'nascimento': return f.nascimento ?? null;
    case 'cpf': return f.cpf ?? null;
    case 'rgFuncional': return f.rgFuncional ?? null;
    case 'endereco': return f.endereco ?? null;
    case 'motorista': return f.noQuadroDeMotoristas;
    case 'cnh': return f.cnh;
    case 'voluntarioPjes': return f.voluntarioPjes;
    default: return null;
  }
}

/** As seções de campos da ficha (abrem para leitura e têm "Editar"), com o nome nas telas: as cinco do pedido mais o Comportamento. */
export type SecaoDeCampos = SecaoDoPedido | 'comportamento';

export const NOME_DA_SECAO_DA_FICHA: Record<SecaoDeCampos, string> = {
  identificacao: 'Identificação',
  contato: 'Contato',
  dados_pessoais: 'Dados pessoais',
  habilitacoes: 'Habilitações',
  voluntariado: 'Voluntariado',
  comportamento: 'Comportamento',
};

/** Os campos de cada seção, na ordem da tela. Os que o militar pode pedir (`pedido`) levam o pedido dele; os outros (posto, função, antiguidade…) são só do Pecúlio. */
export function camposDaSecao(secao: SecaoDeCampos): { campo: string; largo?: boolean; pedido?: boolean }[] {
  switch (secao) {
    case 'identificacao':
      return [{ campo: 'nomeCompleto', largo: true, pedido: true }, { campo: 'nomeGuerra', pedido: true }, { campo: 'sexo', pedido: true }, { campo: 'posto' }, { campo: 'funcao' }, { campo: 'antiguidade' }, { campo: 'abonoPermanencia' }];
    case 'contato':
      return [{ campo: 'telefone', pedido: true }, { campo: 'email', pedido: true }, { campo: 'emailPessoal', pedido: true }];
    case 'dados_pessoais':
      return [{ campo: 'nascimento', pedido: true }, { campo: 'cpf', pedido: true }, { campo: 'rgFuncional', pedido: true }, { campo: 'endereco', largo: true, pedido: true }];
    case 'habilitacoes':
      return [{ campo: 'motorista', pedido: true }, { campo: 'cnh', pedido: true }];
    case 'voluntariado':
      return [{ campo: 'voluntarioPjes', pedido: true }];
    case 'comportamento':
      return [{ campo: 'comportamento' }, { campo: 'boletim' }];
  }
}

/** O rótulo dos campos que não são do pedido. */
export const ROTULO_DO_CAMPO_DA_FICHA: Record<string, string> = {
  posto: 'Patente',
  funcao: 'Função',
  antiguidade: 'Antiguidade',
  abonoPermanencia: 'Abono de permanência',
  comportamento: 'Comportamento',
  boletim: 'Boletim',
};

/** O texto de um campo que não é do pedido (null: sem registro). Os que não se aplicam à ficha de quem olha (o abono sem dados restritos) vêm `undefined` e a linha nem aparece. */
export function textoDoCampoDaFicha(f: FichaMilitar, campo: string): string | null | undefined {
  switch (campo) {
    case 'posto': return f.posto;
    case 'funcao': return f.funcao;
    case 'antiguidade': return f.antiguidade === null ? null : String(f.antiguidade);
    case 'abonoPermanencia': return f.abonoPermanencia === undefined ? undefined : f.abonoPermanencia ? 'Sim' : 'Não';
    case 'comportamento': return f.comportamento;
    case 'boletim': return f.comportamentoBoletim;
    default: return null;
  }
}
