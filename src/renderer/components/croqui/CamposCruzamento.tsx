import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { LIMITE_FAIXAS_POR_LADO } from '@shared/croqui/documento';
import type { BracoCroqui, CruzamentoCroqui, ObjetoCroqui } from '@shared/types/croqui.types';
import { CampoNumero, Contador } from './campos';
import { CamposPerfil } from './CamposPerfil';
import { anguloPermitido, NOMES_BRACOS } from './cruzamento';

const normalizar = (angulo: number) => ((angulo % 360) + 540) % 360 - 180;

export function CamposCruzamento({ cruzamento, onAlterarObjeto }: { cruzamento: CruzamentoCroqui; onAlterarObjeto: (objeto: ObjetoCroqui, chave?: string) => void }) {
  const [indice, setIndice] = useState(0);
  const braco = cruzamento.bracos[indice] ?? cruzamento.bracos[0];
  const alterarBraco = (campos: Partial<BracoCroqui>, campo?: string) => onAlterarObjeto(
    { ...cruzamento, bracos: cruzamento.bracos.map((item, i) => i === indice ? { ...item, ...campos } : item) },
    campo && `${campo}:${cruzamento.id}:${indice}`,
  );
  // O braço B parte de 0 grau nos modelos, por isso serve de referência para o conjunto.
  const rotacao = cruzamento.bracos[1].angulo;
  return <>
    <CampoNumero rotulo="Rotação do conjunto (graus)" valor={normalizar(rotacao)} minimo={-180} maximo={180} onAlterar={graus => onAlterarObjeto(
      { ...cruzamento, bracos: cruzamento.bracos.map(item => ({ ...item, angulo: normalizar(item.angulo + graus - rotacao) })) },
      `rotacao:${cruzamento.id}`,
    )} />

    <div className="grid gap-1.5 border-t pt-3">
      <span className="text-sm font-medium">Braço</span>
      <div className="flex gap-2">
        {cruzamento.bracos.map((_, i) => (
          <Button key={i} type="button" size="icon" variant={i === indice ? 'default' : 'outline'} aria-pressed={i === indice} aria-label={`Braço ${NOMES_BRACOS[i]}`} onClick={() => setIndice(i)}>{NOMES_BRACOS[i]}</Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">A e B formam a via principal. Arraste a ponta de um braço para mudar o ângulo e o comprimento.</p>
    </div>

    <section key={indice} className="grid gap-3">
      <CampoNumero rotulo="Ângulo (graus)" valor={normalizar(braco.angulo)} minimo={-180} maximo={180} onAlterar={angulo => alterarBraco({ angulo: anguloPermitido(cruzamento, indice, angulo) }, 'angulo')} />
      <CampoNumero rotulo="Comprimento na figura (mm)" valor={braco.comprimento / 10} minimo={20} maximo={300} onAlterar={mm => alterarBraco({ comprimento: mm * 10 }, 'comprimento')} />
      {(['faixasDireita', 'faixasEsquerda'] as const).map(campo => {
        const outro = campo === 'faixasDireita' ? braco.faixasEsquerda : braco.faixasDireita;
        return (
          <Contador key={campo} rotulo={campo === 'faixasDireita' ? 'Faixas de saída' : 'Faixas de chegada'} valor={braco[campo]}
            podeRetirar={braco[campo] > 0 && braco[campo] + outro > 1} podeAcrescentar={braco[campo] < LIMITE_FAIXAS_POR_LADO}
            onAlterar={variacao => alterarBraco({ [campo]: braco[campo] + variacao })} />
        );
      })}
      <CampoNumero rotulo="Largura da faixa na figura (mm)" valor={braco.larguraFaixa / 10} minimo={6} maximo={40} onAlterar={mm => alterarBraco({ larguraFaixa: mm * 10 }, 'largura-faixa')} />
      <CamposPerfil perfil={braco} nomesLados={{ esquerda: 'na chegada', direita: 'na saída' }} onAlterar={alterarBraco} />
    </section>
  </>;
}
