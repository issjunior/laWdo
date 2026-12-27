import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router';
import type { AutorizacaoReinicioAtualizacao } from '@shared/atualizacao/atualizacao.types';
import { DialogoSaidaLaudo } from '@/components/laudo/editor/DialogoSaidaLaudo';

interface RegistroAlteracoes {
  pendente: boolean;
  salvando: boolean;
  verificar: () => boolean;
  salvar: () => Promise<boolean>;
  erro: () => string | null;
  /** Salvar abriria um diálogo do sistema; não pode ocorrer em salvamento automático. */
  exigeInteracao?: () => boolean;
}

interface PendenciasParaReinicio {
  listarPendencias: () => string[];
  salvarPendencias: () => Promise<{ salvo: true } | { salvo: false; erro: string }>;
}

const TENTATIVAS_SALVAMENTO = 5;
const ESPERA_ENTRE_TENTATIVAS_MS = 2_000;
const aguardar = (ms: number) => new Promise<void>(resolver => window.setTimeout(resolver, ms));

interface AlteracoesPendentesContexto extends PendenciasParaReinicio {
  registrar: (chave: string, registro: RegistroAlteracoes | null) => void;
  solicitarSaida: (acao: () => void) => void;
}

const ContextoAlteracoesPendentes = createContext<AlteracoesPendentesContexto | null>(null);

export function AlteracoesPendentesProvider({ children }: { children: ReactNode }) {
  const registrosRef = useRef(new Map<string, RegistroAlteracoes>());
  const [revisao, setRevisao] = useState(0);
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const acaoPendenteRef = useRef<(() => void) | null>(null);
  const ocupadoRef = useRef(false);

  const registroAtivo = useCallback(() => Array.from(registrosRef.current.values()).find(registro => registro.verificar() || registro.salvando), []);
  const bloqueador = useBlocker(() => Boolean(registroAtivo()));

  const registrar = useCallback((chave: string, registro: RegistroAlteracoes | null) => {
    if (registro) registrosRef.current.set(chave, registro);
    else registrosRef.current.delete(chave);
    setRevisao(valor => valor + 1);
  }, []);

  const solicitarSaida = useCallback((acao: () => void) => {
    if (acaoPendenteRef.current || ocupadoRef.current) return;
    if (!registroAtivo()) { acao(); return; }
    acaoPendenteRef.current = acao;
    setErro(null);
    setAberto(true);
  }, [registroAtivo]);

  useEffect(() => {
    if (bloqueador.state !== 'blocked' || acaoPendenteRef.current) return;
    solicitarSaida(() => bloqueador.proceed());
  }, [bloqueador, solicitarSaida]);

  useEffect(() => window.ipcAPI.onSolicitarFechamento(() => {
    if (acaoPendenteRef.current) {
      void window.ipcAPI.cancelarFechamento();
      return;
    }
    solicitarSaida(() => { void window.ipcAPI.confirmarFechamento(); });
  }), [solicitarSaida]);

  useEffect(() => {
    window.ipcAPI.protegerFechamento(true);
    return () => window.ipcAPI.protegerFechamento(false);
  }, []);

  const cancelar = useCallback(() => {
    if (ocupadoRef.current) return;
    acaoPendenteRef.current = null;
    setAberto(false);
    setErro(null);
    void window.ipcAPI.cancelarFechamento();
    if (bloqueador.state === 'blocked') bloqueador.reset();
  }, [bloqueador]);

  const concluir = useCallback(() => {
    const acao = acaoPendenteRef.current;
    acaoPendenteRef.current = null;
    setAberto(false);
    setErro(null);
    acao?.();
  }, []);

  const salvar = useCallback(async () => {
    if (ocupadoRef.current) return;
    // Mais de uma tela pode ter alterações, como o texto e o cabeçalho do mesmo laudo.
    const pendentes = Array.from(registrosRef.current.values()).filter(registro => registro.verificar() || registro.salvando);
    if (pendentes.length === 0) { concluir(); return; }
    ocupadoRef.current = true;
    setSalvando(true);
    setErro(null);
    try {
      for (const registro of pendentes) {
        if (await registro.salvar()) continue;
        setErro(registro.erro() || 'Não foi possível salvar todas as alterações. Tente novamente.');
        return;
      }
      concluir();
    } catch (falha: unknown) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível salvar o laudo.');
    } finally {
      ocupadoRef.current = false;
      setSalvando(false);
    }
  }, [concluir]);

  const listarPendencias = useCallback(() => {
    return Array.from(registrosRef.current.entries())
      .filter(([, registro]) => registro.verificar() || registro.salvando)
      .map(([chave]) => chave === 'editor-laudo'
        ? 'O Editor de Laudos possui alterações não salvas.'
        : chave === 'importacao-template' ? 'A revisão de importação de template possui alterações não salvas.'
        : chave === 'cadastro-rep-b601' ? 'O cadastro da REP B-601 possui alterações não salvas.'
        : chave === 'apresentacao-laudo' ? 'O cabeçalho ou o fechamento do laudo possui alterações não salvas.'
        : chave === 'croqui' ? 'O croqui possui alterações não salvas.'
        : 'O Wizard de Laudos possui alterações não salvas.');
  }, []);

  // Salva sem navegar nem descartar. Repete porque figuras e imagens em preparo recusam o salvamento por instantes.
  const salvarPendencias = useCallback<PendenciasParaReinicio['salvarPendencias']>(async () => {
    let motivo: string | null = null;
    const pendentes = () => Array.from(registrosRef.current.values()).filter(registro => registro.verificar() || registro.salvando);
    for (let tentativa = 0; tentativa < TENTATIVAS_SALVAMENTO; tentativa += 1) {
      let recusado = false;
      for (const registro of pendentes()) {
        if (registro.salvando) { recusado = true; continue; }
        if (registro.exigeInteracao?.()) {
          recusado = true;
          motivo = 'Há um croqui ainda não salvo em arquivo. Salve-o antes de continuar.';
          continue;
        }
        try {
          if (!await registro.salvar()) {
            recusado = true;
            motivo = registro.erro();
          }
        } catch (falha: unknown) {
          recusado = true;
          motivo = falha instanceof Error ? falha.message : 'Erro inesperado';
        }
      }
      // Dá tempo para a tela refletir o salvamento antes de conferir.
      await aguardar(recusado ? ESPERA_ENTRE_TENTATIVAS_MS : 100);
      const restantes = pendentes();
      if (restantes.length === 0) return { salvo: true };
      if (restantes.every(registro => registro.exigeInteracao?.())) break;
    }
    return { salvo: false, erro: motivo || 'Não foi possível salvar todas as alterações.' };
  }, []);

  const obterAutorizacaoReinicio = useCallback((): AutorizacaoReinicioAtualizacao => {
    const impedimentos = listarPendencias();
    return { autorizado: impedimentos.length === 0, impedimentos };
  }, [listarPendencias]);

  useEffect(() => {
    const api = window.ipcAPI.atualizacao;
    return api?.onSolicitarReinicio(obterAutorizacaoReinicio);
  }, [obterAutorizacaoReinicio]);

  useEffect(() => {
    if (!aberto || ocupadoRef.current || registroAtivo()) return;
    concluir();
  }, [aberto, concluir, registroAtivo, revisao]);

  const valor = useMemo(() => ({ registrar, solicitarSaida, listarPendencias, salvarPendencias }), [registrar, solicitarSaida, listarPendencias, salvarPendencias]);
  return (
    <ContextoAlteracoesPendentes.Provider value={valor}>
      {children}
      <DialogoSaidaLaudo
        titulo={registrosRef.current.get('croqui')?.verificar() ? 'Salvar alterações do croqui?' : registrosRef.current.get('importacao-template')?.verificar() ? 'Salvar revisão do template?' : registrosRef.current.get('cadastro-rep-b601')?.verificar() ? 'Salvar alterações da REP?' : undefined}
        descricao={registrosRef.current.get('croqui')?.verificar() ? 'O croqui possui alterações não salvas. Deseja salvar antes de continuar?' : registrosRef.current.get('importacao-template')?.verificar() ? 'A revisão da importação ainda não foi salva. Deseja salvar antes de sair?' : registrosRef.current.get('cadastro-rep-b601')?.verificar() ? 'O cadastro da REP possui alterações não salvas. Deseja salvar antes de sair?' : undefined}
        aberto={aberto}
        salvando={salvando || Array.from(registrosRef.current.values()).some(registro => registro.salvando)}
        erro={erro}
        aoAlterarAbertura={novoEstado => { if (!novoEstado) cancelar(); }}
        aoDescartar={concluir}
        aoSalvar={() => { void salvar(); }}
      />
    </ContextoAlteracoesPendentes.Provider>
  );
}

export function useSolicitarSaida(): AlteracoesPendentesContexto['solicitarSaida'] {
  const contexto = useContext(ContextoAlteracoesPendentes);
  if (!contexto) throw new Error('O controle de saída requer seu provider.');
  return contexto.solicitarSaida;
}

// Sem provider nenhuma tela consegue registrar alterações, logo não há o que salvar.
const SEM_PENDENCIAS: PendenciasParaReinicio = {
  listarPendencias: () => [],
  salvarPendencias: async () => ({ salvo: true }),
};

export function usePendenciasParaReinicio(): PendenciasParaReinicio {
  return useContext(ContextoAlteracoesPendentes) ?? SEM_PENDENCIAS;
}

export function useRegistrarAlteracoesPendentes(chave: string, registro: RegistroAlteracoes): void {
  const contexto = useContext(ContextoAlteracoesPendentes);
  if (!contexto) throw new Error('O registro de alterações pendentes requer seu provider.');
  const atualRef = useRef(registro);
  atualRef.current = registro;
  useEffect(() => {
    const ponte: RegistroAlteracoes = {
      get pendente() { return atualRef.current.pendente; },
      get salvando() { return atualRef.current.salvando; },
      verificar: () => atualRef.current.verificar(),
      salvar: () => atualRef.current.salvar(),
      erro: () => atualRef.current.erro(),
      exigeInteracao: () => atualRef.current.exigeInteracao?.() ?? false,
    };
    contexto.registrar(chave, ponte);
    return () => contexto.registrar(chave, null);
  }, [chave, contexto, registro.pendente, registro.salvando]);
}
