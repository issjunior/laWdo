import { useEffect, useState } from 'react';
import { localizarModeloIaPorId, PROVEDORES_IA, type ProvedorIa } from '@shared/catalogos/modelos-ia.catalogo';

const SEM_PROVEDORES: ProvedorIa[] = [];

/** Modelo da sessão e provedores com chave salva. O provedor acompanha o modelo escolhido. */
export function useModelosIaSessao(laudoId: string | undefined) {
  const [modeloIaSessao, setModeloIaSessao] = useState<string | null>(null);
  const [provedorPadrao, setProvedorPadrao] = useState<ProvedorIa | null>(null);
  const [provedoresIa, setProvedoresIa] = useState<ProvedorIa[]>(SEM_PROVEDORES);

  useEffect(() => {
    if (!laudoId) {
      setModeloIaSessao(null);
      setProvedorPadrao(null);
      setProvedoresIa(SEM_PROVEDORES);
      return;
    }

    let ativo = true;
    void window.ipcAPI.ia.obterContexto().then(resposta => {
      const dados: unknown = resposta.data;
      if (!ativo || !resposta.success || !dados || typeof dados !== 'object') return;
      const contexto = dados as { provedor?: unknown; modelo?: unknown; provedoresConfigurados?: unknown };
      const padrao = PROVEDORES_IA.find(provedor => provedor === contexto.provedor);
      if (!padrao || typeof contexto.modelo !== 'string') return;
      const configurados = Array.isArray(contexto.provedoresConfigurados) ? contexto.provedoresConfigurados : [];
      setProvedorPadrao(padrao);
      setModeloIaSessao(contexto.modelo);
      setProvedoresIa(PROVEDORES_IA.filter(provedor => provedor === padrao || configurados.includes(provedor)));
    }).catch(() => undefined);

    return () => { ativo = false; };
  }, [laudoId]);

  return {
    modeloIaSessao,
    setModeloIaSessao,
    provedorIaSessao: localizarModeloIaPorId(modeloIaSessao)?.provedor ?? provedorPadrao,
    provedoresIa,
  };
}
