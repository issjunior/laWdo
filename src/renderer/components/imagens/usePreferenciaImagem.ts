import { useCallback, useEffect, useRef, useState } from 'react';

export interface DefinicaoPreferenciaImagem<T extends string> {
  chave: string;
  padrao: T;
  /** Converte o valor gravado; `null` indica formato inválido. */
  interpretar: (valor: unknown) => T | null;
  serializar: (valor: T) => string;
  tipo: 'string' | 'json';
  descricao: string;
}

export interface MensagemPreferenciaImagem {
  erro: boolean;
  texto: string;
}

/** Leitura, rascunho e gravação de uma preferência, independentes das demais. */
export function usePreferenciaImagem<T extends string>(definicao: DefinicaoPreferenciaImagem<T>) {
  const [estado, setEstado] = useState<'carregando' | 'pronto' | 'erro'>('carregando');
  const [valor, setValor] = useState<T>(definicao.padrao);
  const [salvo, setSalvo] = useState<T | null>(null);
  const [invalido, setInvalido] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<MensagemPreferenciaImagem | null>(null);
  const sequenciaRef = useRef(0);

  const carregar = useCallback(async () => {
    const sequencia = ++sequenciaRef.current;
    setEstado('carregando');
    setMensagem(null);
    try {
      const resposta = await window.ipcAPI.configuracao.obter(definicao.chave);
      if (sequencia !== sequenciaRef.current) return;
      if (!resposta.success) throw new Error('LEITURA_CONFIGURACAO_FALHOU');
      const lido = resposta.data === null || resposta.data === undefined ? definicao.padrao : definicao.interpretar(resposta.data);
      setInvalido(lido === null);
      setSalvo(lido);
      setValor(lido ?? definicao.padrao);
      setEstado('pronto');
    } catch {
      if (sequencia === sequenciaRef.current) setEstado('erro');
    }
  }, [definicao]);

  useEffect(() => {
    void carregar();
    return () => { sequenciaRef.current += 1; };
  }, [carregar]);

  const escolher = (novo: T) => {
    setValor(novo);
    setMensagem(null);
  };

  const salvar = async () => {
    if (estado !== 'pronto') return;
    const escolhido = valor;
    setSalvando(true);
    setMensagem(null);
    try {
      const resposta = await window.ipcAPI.configuracao.salvar(definicao.chave, definicao.serializar(escolhido), definicao.tipo, definicao.descricao);
      if (!resposta.success) throw new Error(resposta.error || 'Não foi possível salvar a preferência.');
      setSalvo(escolhido);
      setInvalido(false);
      setMensagem({ erro: false, texto: 'Preferência salva.' });
    } catch (error: unknown) {
      setMensagem({ erro: true, texto: error instanceof Error ? error.message : 'Erro inesperado' });
    } finally {
      setSalvando(false);
    }
  };

  return {
    estado,
    valor,
    invalido,
    salvando,
    mensagem,
    alterado: estado === 'pronto' && salvo !== null && valor !== salvo,
    escolher,
    salvar,
    recarregar: carregar,
  };
}
