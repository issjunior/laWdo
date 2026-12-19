/**
 * Andamento de um pedido de legenda junto ao botão que o fez: ocupado, modelo sem visão e
 * proposta que não pôde ser aplicada sozinha. Usado em Ilustrações e no seletor de figura.
 */
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { ResultadoFiguraIa } from '@shared/types/ia-figuras.types';

export interface AcoesLegendaIa {
  gerar: (imagemId: string, modelo?: string) => Promise<ResultadoFiguraIa>;
  /** Aplica somente se a legenda do documento ainda for a esperada. */
  aplicar: (imagemId: string, legendaEsperada: string, novaLegenda: string, ocorrenciaId?: string) => Promise<boolean>;
  cancelar: () => Promise<void> | void;
}

export type AvisoLegendaIa =
  | { tipo: 'ocupada'; aguardando: boolean }
  | { tipo: 'modelo'; mensagem: string; modelo: { id: string; rotulo: string } | null }
  | { tipo: 'proposta'; texto: string; mensagem: string };

interface Opcoes {
  gerar: (modelo?: string) => Promise<ResultadoFiguraIa>;
  /** Devolve um aviso quando o texto não pôde ser aplicado. */
  aoGerar: (texto: string) => AvisoLegendaIa | null | Promise<AvisoLegendaIa | null>;
}

const INTERVALO_ESPERA_MS = 1_500;

const copiarProposta = (texto: string) => {
  void window.ipcAPI.ia.copiarResposta(texto).then(resposta => {
    if (!resposta.success) toast.error('Não foi possível copiar a sugestão.');
  });
};

export function useGeracaoLegendaIa({ gerar, aoGerar }: Opcoes) {
  const [gerando, setGerando] = useState(false);
  const [aviso, setAviso] = useState<AvisoLegendaIa | null>(null);
  const montadoRef = useRef(true);
  const esperaRef = useRef(0);
  const modeloRef = useRef<string | undefined>(undefined);
  const opcoesRef = useRef({ gerar, aoGerar });
  opcoesRef.current = { gerar, aoGerar };

  useEffect(() => {
    montadoRef.current = true;
    return () => { montadoRef.current = false; };
  }, []);

  // O painel pode ter sido fechado: a sugestão não aplicada continua disponível para cópia.
  const apresentar = (proximo: AvisoLegendaIa | null) => {
    if (montadoRef.current) {
      setAviso(proximo);
      return;
    }
    if (proximo?.tipo === 'proposta') {
      toast.warning(proximo.mensagem, {
        description: proximo.texto,
        duration: Infinity,
        action: { label: 'Copiar', onClick: () => copiarProposta(proximo.texto) },
      });
    } else if (proximo?.tipo === 'modelo') toast.error(proximo.mensagem);
  };

  const tratar = async (resultado: ResultadoFiguraIa) => {
    if (resultado.tipo === 'texto') apresentar(await opcoesRef.current.aoGerar(resultado.texto));
    else if (resultado.tipo === 'excesso') {
      apresentar({
        tipo: 'proposta',
        texto: resultado.texto,
        mensagem: `A sugestão passou do limite de ${resultado.limite} palavras mesmo após a correção. A legenda anterior foi mantida.`,
      });
    } else if (resultado.tipo === 'modelo_incompativel') {
      apresentar({ tipo: 'modelo', mensagem: resultado.mensagem, modelo: resultado.modelo });
    } else if (resultado.tipo === 'ocupada') apresentar({ tipo: 'ocupada', aguardando: false });
    else toast.error(resultado.mensagem);
  };

  const executar = async (trabalho: () => Promise<void>) => {
    setGerando(true);
    try {
      await trabalho();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível gerar a legenda.');
    } finally {
      if (montadoRef.current) setGerando(false);
    }
  };

  const iniciar = (modelo?: string) => {
    esperaRef.current += 1;
    modeloRef.current = modelo;
    setAviso(null);
    void executar(async () => tratar(await opcoesRef.current.gerar(modelo)));
  };

  /** Aplicação pedida pelo usuário a partir de uma proposta. */
  const concluir = (trabalho: () => Promise<AvisoLegendaIa | null>) => {
    setAviso(null);
    void executar(async () => apresentar(await trabalho()));
  };

  /** Repete o pedido até a outra operação terminar. */
  const aguardar = () => {
    const espera = ++esperaRef.current;
    setAviso({ tipo: 'ocupada', aguardando: true });
    void executar(async () => {
      while (montadoRef.current && esperaRef.current === espera) {
        await new Promise(resolver => setTimeout(resolver, INTERVALO_ESPERA_MS));
        if (!montadoRef.current || esperaRef.current !== espera) return;
        const resultado = await opcoesRef.current.gerar(modeloRef.current);
        if (resultado.tipo !== 'ocupada') {
          setAviso(null);
          await tratar(resultado);
          return;
        }
      }
    });
  };

  const descartar = () => {
    esperaRef.current += 1;
    setAviso(null);
    setGerando(false);
  };

  return { gerando, aviso, iniciar, concluir, aguardar, descartar, copiar: copiarProposta };
}
