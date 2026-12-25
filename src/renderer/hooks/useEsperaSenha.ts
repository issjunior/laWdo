import { useCallback, useEffect, useState } from 'react';

function formatarTempo(segundos: number): string {
  if (segundos < 60) return `${segundos} s`;
  return `${Math.floor(segundos / 60)} min ${String(segundos % 60).padStart(2, '0')} s`;
}

/** Contagem regressiva da espera após erros seguidos de senha. O limite em si é controlado pelo main. */
export function useEsperaSenha() {
  const [fimEspera, setFimEspera] = useState<number | null>(null);
  const [segundosRestantes, setSegundosRestantes] = useState(0);

  const iniciarEspera = useCallback((esperaMs: number | undefined) => {
    if (!esperaMs || esperaMs <= 0) {
      setFimEspera(null);
      setSegundosRestantes(0);
      return;
    }
    setFimEspera(performance.now() + esperaMs);
    setSegundosRestantes(Math.ceil(esperaMs / 1000));
  }, []);

  useEffect(() => {
    if (fimEspera === null) return;
    const temporizador = window.setInterval(() => {
      const restantes = Math.max(0, Math.ceil((fimEspera - performance.now()) / 1000));
      setSegundosRestantes(restantes);
      if (restantes === 0) window.clearInterval(temporizador);
    }, 250);
    return () => window.clearInterval(temporizador);
  }, [fimEspera]);

  const emEspera = segundosRestantes > 0;
  const textoEspera = fimEspera === null
    ? null
    : emEspera ? `Nova tentativa em ${formatarTempo(segundosRestantes)}.` : 'Nova tentativa disponível.';

  return { emEspera, textoEspera, iniciarEspera };
}
