import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import {
  CONFIGURACAO_IMAGEM_IA_PADRAO,
  CONFIGURACAO_PRIVACIDADE_IA_PADRAO,
  PERFIL_RESPOSTA_IA_PADRAO,
  configuracaoImagemIaValida,
  configuracaoPrivacidadeIaValida,
  perfilRespostaIaValido,
  type ConfiguracaoImagemIa,
  type ConfiguracaoPrivacidadeIa,
  type PerfilRespostaIa,
} from '@shared/types/ia.types';
import {
  CHAVE_INSTRUCOES_FIGURAS_IA,
  INSTRUCOES_FIGURAS_IA_PADRAO,
  instrucoesFigurasIaValidas,
  type InstrucoesFigurasIa,
} from '@shared/types/ia-figuras.types';
import {
  CHAVE_INSTRUCAO_REESCRITA_IA,
  INSTRUCAO_REESCRITA_IA_PADRAO,
  instrucaoReescritaIaValida,
  type InstrucaoReescritaIa,
} from '@shared/types/ia-reescrita.types';
import { obterModeloIa, obterModeloPadraoIa } from '@shared/catalogos/modelos-ia.catalogo';

export interface CamposProvedorIa {
  provedor: 'groq' | 'gemini';
  apiKeyGroq?: string;
  apiKeyGemini?: string;
  modeloGroq: string;
  modeloGemini: string;
}

export const CONFIGURACAO_PROVEDOR_IA_PADRAO: CamposProvedorIa = {
  provedor: 'groq',
  apiKeyGroq: '',
  apiKeyGemini: '',
  modeloGroq: obterModeloPadraoIa('groq').id,
  modeloGemini: obterModeloPadraoIa('gemini').id,
};

export type GrupoConfiguracaoIa = 'provedor' | 'perfil' | 'privacidade' | 'imagem' | 'figuras' | 'reescrita';
export type EstadoCarregamentoIa = 'carregando' | 'pronto' | 'erro';
export type MotivoErroCarregamentoIa = 'falha_leitura' | 'valor_invalido';

export interface ProvedorSalvoIa {
  provedor: CamposProvedorIa['provedor'];
  modeloGroq: string;
  modeloGemini: string;
}

/** O que está gravado, sem os rascunhos da tela; `null` enquanto a leitura não confirma o valor. */
export interface ValoresSalvosIa {
  provedor: ProvedorSalvoIa | null;
  perfil: PerfilRespostaIa | null;
  privacidade: ConfiguracaoPrivacidadeIa | null;
  figuras: InstrucoesFigurasIa | null;
  reescrita: InstrucaoReescritaIa | null;
}

const grupos: GrupoConfiguracaoIa[] = ['provedor', 'perfil', 'privacidade', 'imagem', 'figuras', 'reescrita'];
const camposPorChave = {
  provedor_ia: 'provedor',
  modelo_ia_padrao: 'modeloGroq',
  modelo_gemini_padrao: 'modeloGemini',
} as const;

const chavesProvedor = ['provedor_ia', 'modelo_ia_padrao', 'modelo_gemini_padrao'] as const;

const chavesPorGrupo: Record<GrupoConfiguracaoIa, readonly string[]> = {
  provedor: chavesProvedor,
  perfil: ['perfil_resposta_ia'],
  privacidade: ['privacidade_ia'],
  imagem: ['qualidade_imagem_ia'],
  figuras: [CHAVE_INSTRUCOES_FIGURAS_IA],
  reescrita: [CHAVE_INSTRUCAO_REESCRITA_IA],
};

function lerValorResposta(resposta: unknown): string | null {
  if (!resposta || typeof resposta !== 'object' || !('success' in resposta) || resposta.success !== true || !('data' in resposta)) {
    throw new Error('LEITURA_CONFIGURACAO_FALHOU');
  }
  if (resposta.data === null) return null;
  if (typeof resposta.data !== 'string') throw new Error('CONFIGURACAO_INVALIDA');
  return resposta.data;
}

function lerEstrutura<T>(valor: string | null, padrao: T, validar: (entrada: unknown) => entrada is T): T {
  if (valor === null) return padrao;
  let entrada: unknown;
  try {
    entrada = JSON.parse(valor);
  } catch {
    throw new Error('CONFIGURACAO_INVALIDA');
  }
  if (!validar(entrada)) throw new Error('CONFIGURACAO_INVALIDA');
  return entrada;
}

function aplicarCampoProvedor(destino: ProvedorSalvoIa, chave: keyof typeof camposPorChave, valor: string | null): keyof ProvedorSalvoIa {
  const campo = camposPorChave[chave];
  const valorFinal = valor ?? CONFIGURACAO_PROVEDOR_IA_PADRAO[campo];
  if (campo === 'provedor') {
    if (valorFinal !== 'groq' && valorFinal !== 'gemini') throw new Error('CONFIGURACAO_INVALIDA');
    destino.provedor = valorFinal;
  } else {
    if (!valorFinal.trim()) throw new Error('CONFIGURACAO_INVALIDA');
    // Preferência salva com modelo desligado passa a mostrar o substituto.
    destino[campo] = obterModeloIa(campo === 'modeloGroq' ? 'groq' : 'gemini', valorFinal).id;
  }
  return campo;
}

function provedorPadrao(): ProvedorSalvoIa {
  const { provedor, modeloGroq, modeloGemini } = CONFIGURACAO_PROVEDOR_IA_PADRAO;
  return { provedor, modeloGroq, modeloGemini };
}

export function useConfiguracoesIa(formulario: Pick<UseFormReturn<CamposProvedorIa>, 'getFieldState' | 'setValue'>) {
  const formularioRef = useRef(formulario);
  formularioRef.current = formulario;
  const sequenciasRef = useRef<Record<GrupoConfiguracaoIa, number>>({ provedor: 0, perfil: 0, privacidade: 0, imagem: 0, figuras: 0, reescrita: 0 });
  const editadoRef = useRef({ perfil: false, privacidade: false, imagem: false, figuras: false, reescrita: false });
  const [estados, setEstados] = useState<Record<GrupoConfiguracaoIa, EstadoCarregamentoIa>>({
    provedor: 'carregando', perfil: 'carregando', privacidade: 'carregando', imagem: 'carregando', figuras: 'carregando', reescrita: 'carregando',
  });
  const [motivosErro, setMotivosErro] = useState<Record<GrupoConfiguracaoIa, MotivoErroCarregamentoIa | null>>({
    provedor: null, perfil: null, privacidade: null, imagem: null, figuras: null, reescrita: null,
  });
  const [perfil, definirPerfil] = useState<PerfilRespostaIa>(PERFIL_RESPOSTA_IA_PADRAO);
  const [privacidade, definirPrivacidade] = useState<ConfiguracaoPrivacidadeIa>(CONFIGURACAO_PRIVACIDADE_IA_PADRAO);
  const [configuracaoImagem, definirConfiguracaoImagem] = useState<ConfiguracaoImagemIa>(CONFIGURACAO_IMAGEM_IA_PADRAO);
  const [instrucoesFiguras, definirInstrucoesFiguras] = useState<InstrucoesFigurasIa>(INSTRUCOES_FIGURAS_IA_PADRAO);
  const [instrucaoReescrita, definirInstrucaoReescrita] = useState<InstrucaoReescritaIa>(INSTRUCAO_REESCRITA_IA_PADRAO);
  const [chavesConfiguradas, definirChavesConfiguradas] = useState({ groq: false, gemini: false });
  const [chavesProtegidas, definirChavesProtegidas] = useState(false);
  const atualizarChaveConfigurada = useCallback((provedor: 'groq' | 'gemini', configurada: boolean) => {
    definirChavesConfiguradas(atuais => ({ ...atuais, [provedor]: configurada }));
  }, []);
  const [salvos, definirSalvos] = useState<ValoresSalvosIa>({
    provedor: null, perfil: null, privacidade: null, figuras: null, reescrita: null,
  });
  const definirSalvo = useCallback(<G extends keyof ValoresSalvosIa>(grupo: G, valor: ValoresSalvosIa[G]) => {
    definirSalvos(atuais => ({ ...atuais, [grupo]: valor }));
  }, []);

  /** Após gravar, confirma o valor e encerra um erro de leitura anterior do grupo. */
  const registrarSalvo = useCallback(<G extends keyof ValoresSalvosIa>(grupo: G, valor: NonNullable<ValoresSalvosIa[G]>) => {
    sequenciasRef.current[grupo] += 1;
    definirSalvo(grupo, valor);
    setMotivosErro(atuais => ({ ...atuais, [grupo]: null }));
    setEstados(atuais => ({ ...atuais, [grupo]: 'pronto' }));
  }, [definirSalvo]);

  /** Relê o que ficou gravado após uma falha parcial, sem tocar no rascunho. */
  const relerProvedorSalvo = useCallback(async () => {
    const sequencia = sequenciasRef.current.provedor;
    try {
      const credenciais = await window.ipcAPI.ia.obterEstadoCredenciais();
      const respostas = await Promise.all(chavesProvedor.map(chave => window.ipcAPI.configuracao.obter(chave)));
      if (!credenciais.success || !credenciais.data) throw new Error('LEITURA_CONFIGURACAO_FALHOU');
      const lido = provedorPadrao();
      respostas.forEach((resposta, indice) => aplicarCampoProvedor(lido, chavesProvedor[indice], lerValorResposta(resposta)));
      if (sequencia !== sequenciasRef.current.provedor) return;
      definirChavesConfiguradas({ groq: credenciais.data.groqConfigurada, gemini: credenciais.data.geminiConfigurada });
      definirChavesProtegidas(credenciais.data.protegida);
      definirSalvo('provedor', lido);
    } catch {
      if (sequencia === sequenciasRef.current.provedor) definirSalvo('provedor', null);
    }
  }, [definirSalvo]);

  const setPerfil: Dispatch<SetStateAction<PerfilRespostaIa>> = useCallback(valor => {
    editadoRef.current.perfil = true;
    definirPerfil(valor);
  }, []);
  const setPrivacidade: Dispatch<SetStateAction<ConfiguracaoPrivacidadeIa>> = useCallback(valor => {
    editadoRef.current.privacidade = true;
    definirPrivacidade(valor);
  }, []);
  const setConfiguracaoImagem: Dispatch<SetStateAction<ConfiguracaoImagemIa>> = useCallback(valor => {
    editadoRef.current.imagem = true;
    definirConfiguracaoImagem(valor);
  }, []);

  const setInstrucoesFiguras: Dispatch<SetStateAction<InstrucoesFigurasIa>> = useCallback(valor => {
    editadoRef.current.figuras = true;
    definirInstrucoesFiguras(valor);
  }, []);

  const setInstrucaoReescrita: Dispatch<SetStateAction<InstrucaoReescritaIa>> = useCallback(valor => {
    editadoRef.current.reescrita = true;
    definirInstrucaoReescrita(valor);
  }, []);

  const carregarGrupo = useCallback(async (grupo: GrupoConfiguracaoIa) => {
    const sequencia = ++sequenciasRef.current[grupo];
    setEstados(atuais => ({ ...atuais, [grupo]: 'carregando' }));
    setMotivosErro(atuais => ({ ...atuais, [grupo]: null }));
    if (grupo !== 'imagem') definirSalvo(grupo, null);
    const chaves = chavesPorGrupo[grupo];
    const resultados = await Promise.allSettled(chaves.map(chave => window.ipcAPI.configuracao.obter(chave)));
    if (sequenciasRef.current[grupo] !== sequencia) return;

    if (grupo === 'provedor') {
      try {
        const resposta = await window.ipcAPI.ia.obterEstadoCredenciais();
        if (!resposta.success || !resposta.data) throw new Error('LEITURA_CONFIGURACAO_FALHOU');
        definirChavesConfiguradas({ groq: resposta.data.groqConfigurada, gemini: resposta.data.geminiConfigurada });
        definirChavesProtegidas(resposta.data.protegida);
      } catch {
        setMotivosErro(atuais => ({ ...atuais, provedor: 'falha_leitura' }));
        setEstados(atuais => ({ ...atuais, provedor: 'erro' }));
        return;
      }
    }

    let motivoErro: MotivoErroCarregamentoIa | null = null;
    const provedorLido = provedorPadrao();
    resultados.forEach((resultado, indice) => {
      try {
        if (resultado.status === 'rejected') throw new Error('LEITURA_CONFIGURACAO_FALHOU');
        const valor = lerValorResposta(resultado.value);
        if (grupo === 'provedor') {
          const campo = aplicarCampoProvedor(provedorLido, chavesProvedor[indice], valor);
          if (!formularioRef.current.getFieldState(campo).isDirty) formularioRef.current.setValue(campo, provedorLido[campo]);
        } else if (grupo === 'perfil') {
          const perfilLido = lerEstrutura(valor, PERFIL_RESPOSTA_IA_PADRAO, perfilRespostaIaValido);
          definirSalvo('perfil', perfilLido);
          if (!editadoRef.current.perfil) definirPerfil(perfilLido);
        } else if (grupo === 'privacidade') {
          const privacidadeLida = lerEstrutura(valor, CONFIGURACAO_PRIVACIDADE_IA_PADRAO, configuracaoPrivacidadeIaValida);
          definirSalvo('privacidade', privacidadeLida);
          if (!editadoRef.current.privacidade) definirPrivacidade(privacidadeLida);
        } else if (grupo === 'imagem') {
          const imagemLida = lerEstrutura(valor, CONFIGURACAO_IMAGEM_IA_PADRAO, configuracaoImagemIaValida);
          if (!editadoRef.current.imagem) definirConfiguracaoImagem(imagemLida);
        } else if (grupo === 'figuras') {
          const instrucoesLidas = lerEstrutura(valor, INSTRUCOES_FIGURAS_IA_PADRAO, instrucoesFigurasIaValidas);
          definirSalvo('figuras', instrucoesLidas);
          if (!editadoRef.current.figuras) definirInstrucoesFiguras(instrucoesLidas);
        } else if (grupo === 'reescrita') {
          const instrucaoLida = lerEstrutura(valor, INSTRUCAO_REESCRITA_IA_PADRAO, instrucaoReescritaIaValida);
          definirSalvo('reescrita', instrucaoLida);
          if (!editadoRef.current.reescrita) definirInstrucaoReescrita(instrucaoLida);
        }
      } catch (erro) {
        // Preferência ilegível pode ser regravada: a tela parte da opção mais restritiva.
        if (grupo === 'privacidade' && erro instanceof Error && erro.message === 'CONFIGURACAO_INVALIDA' && !editadoRef.current.privacidade) {
          definirPrivacidade({ versao: 1, enviarConteudoIntegral: false });
        }
        if (erro instanceof Error && erro.message === 'CONFIGURACAO_INVALIDA') motivoErro = 'valor_invalido';
        else if (!motivoErro) motivoErro = 'falha_leitura';
      }
    });
    if (grupo === 'provedor' && !motivoErro) definirSalvo('provedor', provedorLido);
    setMotivosErro(atuais => ({ ...atuais, [grupo]: motivoErro }));
    setEstados(atuais => ({ ...atuais, [grupo]: motivoErro ? 'erro' : 'pronto' }));
  }, [definirSalvo]);

  useEffect(() => {
    const sequencias = sequenciasRef.current;
    void Promise.allSettled(grupos.map(grupo => carregarGrupo(grupo)));
    return () => { grupos.forEach(grupo => { sequencias[grupo] += 1; }); };
  }, [carregarGrupo]);

  return {
    estados,
    motivosErro,
    recarregarGrupo: carregarGrupo,
    perfil,
    setPerfil,
    privacidade,
    setPrivacidade,
    configuracaoImagem,
    setConfiguracaoImagem,
    instrucoesFiguras,
    setInstrucoesFiguras,
    instrucaoReescrita,
    setInstrucaoReescrita,
    chavesConfiguradas,
    chavesProtegidas,
    atualizarChaveConfigurada,
    salvos,
    registrarSalvo,
    relerProvedorSalvo,
  };
}
