import { toast } from 'sonner';
import type { FalhaAtualizacao } from '@shared/atualizacao/atualizacao.types';

export async function copiarDetalhesFalha(falha: FalhaAtualizacao): Promise<void> {
  try {
    const resposta = await window.ipcAPI.atualizacao?.copiarDetalhes(falha);
    if (resposta?.success) toast.success('Detalhes do erro copiados.');
    else toast.error('Não foi possível copiar os detalhes do erro.');
  } catch {
    toast.error('Não foi possível copiar os detalhes do erro.');
  }
}

export const instalaAutomaticamente = (formato: string | undefined): boolean => formato === 'nsis' || formato === 'AppImage';
