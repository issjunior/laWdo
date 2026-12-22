import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ObjetoCroqui, ViaCroqui } from '@shared/types/croqui.types';
import { CampoNumero, Contador } from './campos';
import { CamposPerfil } from './CamposPerfil';
import { acrescentarTransicao, alterarFaixas, alterarLarguraFaixa, alterarTransicao, removerTransicao, type LadoVia } from './secoes';

const LADOS: { campo: LadoVia; nome: string }[] = [
  { campo: 'faixasEsquerda', nome: 'à esquerda' },
  { campo: 'faixasDireita', nome: 'à direita' },
];

export function CamposVia({ via, onAlterarObjeto }: { via: ViaCroqui; onAlterarObjeto: (objeto: ObjetoCroqui, chave?: string) => void }) {
  const [base] = via.secoes;
  return <>
    {LADOS.map(({ campo, nome }) => (
      <Contador key={campo} rotulo={`Faixas ${nome}`} valor={base[campo]}
        podeRetirar={Boolean(alterarFaixas(via, campo, -1))} podeAcrescentar={Boolean(alterarFaixas(via, campo, 1))}
        onAlterar={variacao => { const nova = alterarFaixas(via, campo, variacao); if (nova) onAlterarObjeto(nova); }} />
    ))}
    <p className="text-xs text-muted-foreground">As faixas à direita seguem do início para o fim do trecho; à esquerda, o sentido oposto. Para mão única, deixe um lado sem faixas.</p>
    <CampoNumero rotulo="Largura da faixa na figura (mm)" valor={base.larguraFaixa / 10} minimo={6} maximo={40} onAlterar={mm => onAlterarObjeto(alterarLarguraFaixa(via, mm * 10), `largura-faixa:${via.id}`)} />

    <section className="grid gap-2 border-t pt-3">
      <h3 className="text-sm font-semibold">Mudanças de faixa</h3>
      {via.secoes.slice(1).map((secao, i) => {
        const indice = i + 1;
        return (
          <div key={indice} className="grid gap-2 rounded-md border p-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Mudança {indice}</span>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remover mudança ${indice}`} onClick={() => onAlterarObjeto(removerTransicao(via, indice))}><Trash2 /></Button>
            </div>
            {LADOS.map(({ campo, nome }) => (
              <Contador key={campo} rotulo={`Faixas ${nome} (depois)`} valor={secao[campo]}
                podeRetirar={Boolean(alterarTransicao(via, indice, campo, secao[campo] - 1))}
                podeAcrescentar={Boolean(alterarTransicao(via, indice, campo, secao[campo] + 1))}
                onAlterar={variacao => { const nova = alterarTransicao(via, indice, campo, secao[campo] + variacao); if (nova) onAlterarObjeto(nova); }} />
            ))}
          </div>
        );
      })}
      {LADOS.map(({ campo, nome }) => (
        <div key={campo} className="grid grid-cols-2 gap-2">
          {([-1, 1] as const).map(variacao => {
            const nova = acrescentarTransicao(via, campo, variacao);
            return (
              <Button key={variacao} type="button" variant="outline" size="sm" className="h-auto whitespace-normal py-1.5" disabled={!nova} onClick={() => { if (nova) onAlterarObjeto(nova); }}>
                {variacao < 0 ? 'Fechar' : 'Abrir'} faixa {nome}
              </Button>
            );
          })}
        </div>
      ))}
      {via.secoes.length > 1 && <p className="text-xs text-muted-foreground">Com a via selecionada, arraste a alça laranja (início) e a verde (fim) de cada mudança.</p>}
    </section>

    <section className="grid gap-3 border-t pt-3">
      <CamposPerfil perfil={via} nomesLados={{ esquerda: 'à esquerda', direita: 'à direita' }}
        onAlterar={(campos, campo) => onAlterarObjeto({ ...via, ...campos }, campo && `${campo}:${via.id}`)} />
    </section>
    <Button type="button" variant="outline" size="sm" onClick={() => {
      const { inicio, fim } = via.eixo;
      onAlterarObjeto({ ...via, eixo: { inicio, fim, meio: { x: (inicio.x + fim.x) / 2, y: (inicio.y + fim.y) / 2 } } });
    }}>Endireitar via</Button>
    <p className="text-xs text-muted-foreground">Arraste as alças das pontas para mudar o trecho e a do meio para curvar.</p>
  </>;
}
