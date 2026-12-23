import { vi } from 'vitest';

/** O setup de interface fixa `randomUUID`; o croqui precisa de identificadores distintos. */
export function usarIdentificadoresDistintos(): void {
  let sequencia = 0;
  vi.mocked(crypto.randomUUID).mockImplementation(() => `00000000-0000-0000-0000-${String(++sequencia).padStart(12, '0')}`);
}
