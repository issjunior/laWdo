import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { toast } from 'sonner';
import type { MensagemConversaIa } from '@shared/types/conversa-ia.types';
import type { ChatMessage } from '@/components/ai/tipos-conversa';

const FALHA_CARGA = 'Não foi possível carregar a conversa salva deste laudo.';
const FALHA_GRAVACAO = 'Não foi possível salvar a conversa neste computador.';
const FALHA_TAMANHO = 'A conversa ficou grande demais para ser salva. Limpe a conversa para voltar a salvar.';

/** Só o que pode ir ao arquivo: sem miniaturas, alvos de edição nem propostas de sessões encerradas. */
export function paraArquivo(mensagem: ChatMessage): MensagemConversaIa {
  return {
    id: mensagem.id,
    role: mensagem.role,
    content: mensagem.content,
    timestamp: mensagem.timestamp,
    acao: mensagem.acao,
    contexto: mensagem.contexto,
    evidencias: mensagem.evidencias,
    estadoConsulta: mensagem.estadoConsulta,
    modeloConsulta: mensagem.modeloConsulta,
    perguntaConsulta: mensagem.perguntaConsulta,
    recomendacao: mensagem.recomendacao,
    proximaPergunta: mensagem.proximaPergunta,
    limiteExcedido: mensagem.limiteExcedido,
    protegido: mensagem.protegido,
    inseridaEm: mensagem.inseridaEm,
    figura: mensagem.figura,
    figurasConsulta: mensagem.figurasConsulta,
    // A substituição depende do trecho capturado nesta sessão e não volta com o arquivo.
    aplicacao: mensagem.aplicacao === 'inserir' ? 'inserir' : undefined,
    permiteAplicacao: mensagem.aplicacao === 'substituir' ? false : mensagem.permiteAplicacao,
  };
}

interface ControleConversa {
  laudoId: string;
  geracao: number;
  persistente: boolean;
  pronta: boolean;
  /** Retrato do último pedido de gravação, para não repetir o que já está no arquivo. */
  gravada: string;
  pedido: number;
}

/**
 * Recupera a conversa do laudo e grava cada mudança. Uma falha fica visível e pode ser repetida
 * sem nova chamada à IA; enquanto a carga não se confirma, nada é gravado por cima do arquivo.
 */
export function useConversaPersistida(
  laudoId: string | undefined,
  mensagens: ChatMessage[],
  setMensagens: Dispatch<SetStateAction<ChatMessage[]>>,
) {
  const [falha, setFalha] = useState<{ origem: 'carga' | 'gravacao'; mensagem: string } | null>(null);
  const controleRef = useRef<ControleConversa | null>(null);
  const mensagensRef = useRef(mensagens);
  mensagensRef.current = mensagens;

  const carregar = useCallback(async () => {
    const controle = controleRef.current;
    if (!controle) return;
    try {
      const resposta = await window.ipcAPI.ia.carregarConversa(controle.laudoId);
      if (controleRef.current !== controle) return;
      if (!resposta.success || !resposta.data) {
        setFalha({ origem: 'carga', mensagem: resposta.error === 'SESSAO_AUSENTE' || !resposta.error ? FALHA_CARGA : resposta.error });
        return;
      }
      const { mensagens: salvas, geracao, persistente, aviso } = resposta.data;
      Object.assign(controle, { geracao, persistente, pronta: true, gravada: JSON.stringify(salvas.map(paraArquivo)) });
      setFalha(null);
      if (aviso) toast.warning(aviso);
      if (!salvas.length) {
        // Perguntas feitas durante a carga ainda não foram gravadas.
        setMensagens(atual => atual.length ? [...atual] : atual);
        return;
      }
      const ids = new Set(salvas.map(mensagem => mensagem.id));
      setMensagens(atual => [...salvas, ...atual.filter(mensagem => !ids.has(mensagem.id))]);
    } catch {
      if (controleRef.current === controle) setFalha({ origem: 'carga', mensagem: FALHA_CARGA });
    }
  }, [setMensagens]);

  const gravar = useCallback(async () => {
    const controle = controleRef.current;
    if (!controle?.pronta || !controle.persistente) return;
    const retrato = mensagensRef.current.map(paraArquivo);
    const texto = JSON.stringify(retrato);
    if (texto === controle.gravada) return;
    controle.gravada = texto;
    const pedido = ++controle.pedido;
    let erro: string | null = null;
    try {
      const resposta = await window.ipcAPI.ia.gravarConversa(controle.laudoId, controle.geracao, retrato);
      if (!resposta.success) erro = resposta.error || FALHA_GRAVACAO;
    } catch {
      erro = FALHA_GRAVACAO;
    }
    if (controleRef.current !== controle || pedido !== controle.pedido) return;
    if (!erro) {
      setFalha(null);
      return;
    }
    if (erro === 'CONVERSA_ENCERRADA') {
      // Laudo concluído ou restaurado: vale o que está no computador, não o que ficou na tela.
      controle.pronta = false;
      setMensagens([]);
      void carregar();
      return;
    }
    controle.gravada = '';
    setFalha({ origem: 'gravacao', mensagem: erro === 'CONVERSA_GRANDE' ? FALHA_TAMANHO : FALHA_GRAVACAO });
  }, [carregar, setMensagens]);

  useEffect(() => {
    setFalha(null);
    controleRef.current = laudoId
      ? { laudoId, geracao: 0, persistente: false, pronta: false, gravada: '[]', pedido: 0 }
      : null;
    void carregar();
  }, [laudoId, carregar]);

  useEffect(() => { void gravar(); }, [mensagens, gravar]);

  return {
    falha: falha?.mensagem ?? null,
    tentarNovamente: () => { void (falha?.origem === 'carga' ? carregar() : gravar()); },
  };
}
