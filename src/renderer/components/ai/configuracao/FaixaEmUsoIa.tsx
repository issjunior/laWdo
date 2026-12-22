import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import type { EstadoCarregamentoIa, MotivoErroCarregamentoIa, ValoresSalvosIa } from '@/hooks/useConfiguracoesIa';
import { obterModeloIa } from '@shared/catalogos/modelos-ia.catalogo';
import { deveMascararConteudoIa } from '@shared/types/ia.types';

interface Props {
  salvos: Pick<ValoresSalvosIa, 'provedor' | 'privacidade'>;
  estadoProvedor: EstadoCarregamentoIa;
  estadoPrivacidade: EstadoCarregamentoIa;
  motivoErroPrivacidade: MotivoErroCarregamentoIa | null;
  chavesConfiguradas: { groq: boolean; gemini: boolean };
}

function Item({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

/** Mostra somente o que está gravado; rascunhos da tela não aparecem aqui. */
export function FaixaEmUsoIa({ salvos, estadoProvedor, estadoPrivacidade, motivoErroPrivacidade, chavesConfiguradas }: Props) {
  const { provedor: salvo, privacidade } = salvos;
  const semProvedor = estadoProvedor === 'carregando' ? 'Carregando...' : 'Indisponível';
  const modelo = salvo && obterModeloIa(salvo.provedor, salvo.provedor === 'gemini' ? salvo.modeloGemini : salvo.modeloGroq).rotulo;
  const semPrivacidade = estadoPrivacidade === 'carregando'
    ? 'Carregando...'
    : motivoErroPrivacidade === 'valor_invalido' ? 'Corrompida (envios bloqueados)' : 'Indisponível';

  return (
    <section aria-label="Em uso" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-muted/30 px-4 py-3 text-sm">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Em uso</span>
      <dl className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Item rotulo="Modelo">{modelo ?? semProvedor}</Item>
        <Item rotulo="Chave">
          {!salvo ? semProvedor : (
            <Badge variant={chavesConfiguradas[salvo.provedor] ? 'secondary' : 'destructive'}>
              {chavesConfiguradas[salvo.provedor] ? 'Salva' : 'Não configurada'}
            </Badge>
          )}
        </Item>
        <Item rotulo="Privacidade">
          {!privacidade ? semPrivacidade : (
            <Badge variant="outline" className={deveMascararConteudoIa(privacidade)
              ? 'border-green-600/40 bg-green-500/10'
              : 'border-amber-500/50 bg-amber-500/10'}>
              {deveMascararConteudoIa(privacidade) ? 'Modo protegido' : 'Conteúdo integral'}
            </Badge>
          )}
        </Item>
      </dl>
    </section>
  );
}
