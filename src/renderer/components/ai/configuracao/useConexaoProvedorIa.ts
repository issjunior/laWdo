import { useEffect, useRef, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { obterMensagemErroConexaoIa } from '@/components/ai/configuracao/mensagens-conexao-ia';
import type { CamposProvedorIa, useConfiguracoesIa } from '@/hooks/useConfiguracoesIa';

export interface ResultadoTesteConexaoIa {
  status: 'success' | 'error' | 'cancelado';
  title: string;
  message: string;
  proxy?: boolean;
}

interface Parametros extends Pick<ReturnType<typeof useConfiguracoesIa>, 'atualizarChaveConfigurada' | 'registrarSalvo' | 'relerProvedorSalvo'> {
  form: UseFormReturn<CamposProvedorIa>;
  pronto: boolean;
}

const getMensagemErro = (erro: unknown): string =>
  erro instanceof Error ? erro.message : 'Erro inesperado';

/** Salvamento, remoção de chave e teste de conexão. Vive na página para o teste continuar ao trocar de aba. */
export function useConexaoProvedorIa({ form, pronto, atualizarChaveConfigurada, registrarSalvo, relerProvedorSalvo }: Parametros) {
  const [salvando, setSalvando] = useState(false);
  const [testando, setTestando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultadoTeste, setResultadoTeste] = useState<ResultadoTesteConexaoIa | null>(null);
  const [tempoTesteSegundos, setTempoTesteSegundos] = useState(0);
  const operacaoTesteRef = useRef<string | null>(null);

  useEffect(() => {
    if (!testando) return undefined;
    setTempoTesteSegundos(0);
    const intervalo = window.setInterval(() => setTempoTesteSegundos(atual => atual + 1), 1_000);
    return () => window.clearInterval(intervalo);
  }, [testando]);

  useEffect(() => () => {
    const operationId = operacaoTesteRef.current;
    if (!operationId) return;
    operacaoTesteRef.current = null;
    void window.ipcAPI.ia.cancelar(operationId);
  }, []);

  const cancelarTeste = async () => {
    const operationId = operacaoTesteRef.current;
    if (!operationId) return;
    await window.ipcAPI.ia.cancelar(operationId);
  };

  /** Provedor, modelo ou chave mudaram: o resultado deixa de valer e um teste em curso é descartado. */
  const descartarTeste = () => {
    setErro(null);
    setResultadoTeste(null);
    if (!operacaoTesteRef.current) return;
    void cancelarTeste();
    operacaoTesteRef.current = null;
    setTestando(false);
  };

  const salvar = form.handleSubmit(async data => {
    if (!pronto || salvando || operacaoTesteRef.current) return;
    try {
      setSalvando(true);
      setErro(null);

      // Campo em branco mantém a chave guardada; a remoção é uma ação própria.
      const groq = data.apiKeyGroq?.trim();
      const gemini = data.apiKeyGemini?.trim();
      const credenciais = { ...(groq ? { groq } : {}), ...(gemini ? { gemini } : {}) };
      // Todas as gravações terminam antes de uma eventual releitura.
      const resultados = await Promise.allSettled([
        window.ipcAPI.configuracao.salvar('provedor_ia', data.provedor, 'texto', 'Provedor de IA selecionado'),
        window.ipcAPI.ia.salvarCredenciais(credenciais),
        window.ipcAPI.configuracao.salvar('modelo_ia_padrao', data.modeloGroq, 'texto', 'Modelo padrão Groq'),
        window.ipcAPI.configuracao.salvar('modelo_gemini_padrao', data.modeloGemini, 'texto', 'Modelo padrão Gemini'),
      ]);

      const falha = resultados.find(resultado => resultado.status === 'rejected' || !resultado.value.success);
      if (falha) {
        setErro((falha.status === 'fulfilled' && falha.value.error) || 'Erro ao salvar configurações');
        await relerProvedorSalvo();
        return;
      }
      if (groq) {
        atualizarChaveConfigurada('groq', true);
        form.setValue('apiKeyGroq', '');
      }
      if (gemini) {
        atualizarChaveConfigurada('gemini', true);
        form.setValue('apiKeyGemini', '');
      }
      registrarSalvo('provedor', { provedor: data.provedor, modeloGroq: data.modeloGroq, modeloGemini: data.modeloGemini });
      toast.success('Configurações salvas com sucesso!');
    } catch {
      setErro('Erro ao salvar configurações');
    } finally {
      setSalvando(false);
    }
  });

  const removerChave = async (provedor: CamposProvedorIa['provedor']) => {
    try {
      descartarTeste();
      const resposta = await window.ipcAPI.ia.salvarCredenciais({ [provedor]: '' });
      if (!resposta.success) {
        setErro(resposta.error || 'Não foi possível remover a chave.');
        return;
      }
      atualizarChaveConfigurada(provedor, false);
      form.setValue(provedor === 'gemini' ? 'apiKeyGemini' : 'apiKeyGroq', '');
      toast.success('Chave removida.');
    } catch (error: unknown) {
      setErro(getMensagemErro(error));
    }
  };

  const testar = async () => {
    if (!pronto) return;
    const operationId = crypto.randomUUID();
    operacaoTesteRef.current = operationId;
    const valores = form.getValues();
    const provedorNome = valores.provedor === 'gemini' ? 'Gemini' : 'Groq';
    const apiKey = valores.provedor === 'gemini' ? valores.apiKeyGemini : valores.apiKeyGroq;
    const modelo = valores.provedor === 'gemini' ? valores.modeloGemini : valores.modeloGroq;
    try {
      setTestando(true);
      setErro(null);
      setResultadoTeste(null);

      const r = await window.ipcAPI.ia.testarConexao({
        operationId,
        provedor: valores.provedor,
        apiKey: apiKey?.trim() || '',
        modelo,
      });
      if (operacaoTesteRef.current !== operationId) return;

      if (r.success) {
        const msg = `Conexão com a API ${provedorNome} estabelecida com sucesso!`;
        setResultadoTeste({ status: 'success', title: 'Conexão validada', message: msg });
        window.ipcAPI.logInfo('IA', msg);
      } else if (r.error?.split(':')[0] === 'CANCELADO') {
        setResultadoTeste({ status: 'cancelado', title: 'Teste cancelado', message: 'Teste de conexão cancelado.' });
      } else {
        const apresentado = obterMensagemErroConexaoIa(r.error, provedorNome);
        setResultadoTeste({ status: 'error', title: apresentado.titulo, message: apresentado.mensagem, proxy: r.error?.split(':')[0] === 'PROXY_AUTENTICACAO' });
        window.ipcAPI.logError('IA', apresentado.mensagem, r.error);
      }
    } catch (error: unknown) {
      if (operacaoTesteRef.current !== operationId) return;
      const msg = `O aplicativo não conseguiu concluir o teste com o ${provedorNome}. Verifique a conexão com a internet e tente novamente. Detalhe técnico: ${getMensagemErro(error)}`;
      setResultadoTeste({ status: 'error', title: 'Falha ao executar o teste', message: msg });
      window.ipcAPI.logError('IA', msg, error);
    } finally {
      if (operacaoTesteRef.current === operationId) {
        operacaoTesteRef.current = null;
        setTestando(false);
      }
    }
  };

  return { salvando, testando, erro, resultadoTeste, tempoTesteSegundos, salvar, removerChave, testar, cancelarTeste, descartarTeste };
}
