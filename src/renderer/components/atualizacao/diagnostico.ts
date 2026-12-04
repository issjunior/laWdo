import { toast } from 'sonner';
import type { FalhaAtualizacao } from '@shared/atualizacao/atualizacao.types';

export async function copiarDetalhesFalha(falha: FalhaAtualizacao, versao: string | undefined): Promise<void> {
  const detalhes = [
    `Código: ${falha.codigo}`,
    `Etapa: ${falha.etapa}`,
    `Ocorrido em: ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(falha.ocorridoEm))}`,
    `Versão do laWdo: v${versao ?? 'não identificada'}`,
    `Detalhe técnico: ${falha.detalheTecnico}`,
    'Anexe os logs locais pelo canal autorizado, sem incluir dados de REPs, laudos, credenciais ou chaves.',
    'Desenvolvedor: izaias.santos@policiacientifica.pr.gov.br',
    'Projeto: https://github.com/issjunior/laWdo',
  ].join('\n');
  try {
    await navigator.clipboard.writeText(detalhes);
    toast.success('Detalhes do erro copiados.');
  } catch {
    toast.error('Não foi possível copiar os detalhes do erro.');
  }
}

export const instalaAutomaticamente = (formato: string | undefined): boolean => formato === 'nsis' || formato === 'AppImage';
