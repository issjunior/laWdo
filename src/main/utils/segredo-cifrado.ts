const PREFIXOS_CHROMIUM = ['v10', 'v11'];
const CABECALHO_DPAPI = Buffer.from('01000000d08c9ddf0115d1118c7a00c04fc297eb', 'hex');
const TAMANHO_MINIMO = 19;

/** Reconhece um segredo que continua cifrado após a leitura: foi gravado em outra instalação ou perdeu a chave local. */
export function pareceSegredoCifrado(valor: string): boolean {
  if (valor.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(valor)) return false;
  const conteudo = Buffer.from(valor, 'base64');
  return conteudo.length >= TAMANHO_MINIMO
    && (PREFIXOS_CHROMIUM.includes(conteudo.toString('latin1', 0, 3))
      || conteudo.subarray(0, CABECALHO_DPAPI.length).equals(CABECALHO_DPAPI));
}

interface CredenciaisGdlLidas {
  login: string | null;
  senha: string | null;
  cpfUsuario: string | null;
}

/** Descarta o que não pôde ser decifrado, para nunca ser enviado ao GDL nem exibido na tela. */
export function descartarCredenciaisIlegiveis(lidas: CredenciaisGdlLidas): { login: string; senha: string; cpfUsuario: string; ilegiveis: boolean } {
  const login = lidas.login ?? '';
  const senha = lidas.senha ?? '';
  const cpfUsuario = lidas.cpfUsuario ?? '';
  const ilegiveis = pareceSegredoCifrado(login) || pareceSegredoCifrado(senha);
  return {
    login: ilegiveis ? '' : login,
    senha: ilegiveis ? '' : senha,
    cpfUsuario: pareceSegredoCifrado(cpfUsuario) ? '' : cpfUsuario,
    ilegiveis,
  };
}
