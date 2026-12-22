import { LIMITE_LARGURA_LATERAL, LIMITE_LARGURA_VEGETACAO, PERFIL_VIA_PADRAO } from '@shared/croqui/documento';
import type { PerfilViaCroqui } from '@shared/types/croqui.types';
import { CampoMarcacao, CampoNumero, CampoSelecao } from './campos';

const SUPERFICIES = { asfalto: 'Asfalto', terra: 'Terra' };
const EIXOS = { seccionada: 'Seccionada', continua: 'Contínua', dupla: 'Dupla contínua', nenhuma: 'Sem pintura' };
const DIVISORIAS = { seccionada: 'Seccionadas', continua: 'Contínuas', nenhuma: 'Sem pintura' };

interface Props {
  perfil: PerfilViaCroqui;
  nomesLados: { esquerda: string; direita: string };
  /** `campo` agrupa a digitação seguida em uma única operação de desfazer. */
  onAlterar: (campos: Partial<PerfilViaCroqui>, campo?: string) => void;
}

export function CamposPerfil({ perfil, nomesLados, onAlterar }: Props) {
  const lados = [
    { nome: nomesLados.esquerda, acostamento: 'acostamentoEsquerda', meioFio: 'meioFioEsquerda', vegetacao: 'vegetacaoEsquerda' },
    { nome: nomesLados.direita, acostamento: 'acostamentoDireita', meioFio: 'meioFioDireita', vegetacao: 'vegetacaoDireita' },
  ] as const;
  const { pintura } = perfil;
  return <>
    <CampoSelecao rotulo="Piso" valor={perfil.superficie} opcoes={SUPERFICIES} onAlterar={superficie => onAlterar({
      superficie,
      // Via de terra nasce sem pintura; o perito pode reativá-la.
      pintura: superficie === 'terra' ? { eixo: 'nenhuma', divisorias: 'nenhuma', bordas: false } : { ...PERFIL_VIA_PADRAO.pintura },
    })} />
    {lados.map(lado => (
      <div key={lado.acostamento} className="grid gap-1.5">
        <CampoNumero rotulo={`Acostamento ${lado.nome} (mm)`} valor={perfil[lado.acostamento] / 10} minimo={0} maximo={LIMITE_LARGURA_LATERAL / 10} onAlterar={mm => onAlterar({ [lado.acostamento]: mm * 10 }, lado.acostamento)} />
        <CampoMarcacao rotulo={`Meio-fio ${lado.nome}`} marcado={perfil[lado.meioFio]} onAlterar={marcado => onAlterar({ [lado.meioFio]: marcado })} />
        <CampoNumero rotulo={`Mata ${lado.nome} (mm)`} valor={perfil[lado.vegetacao] / 10} minimo={0} maximo={LIMITE_LARGURA_VEGETACAO / 10} onAlterar={mm => onAlterar({ [lado.vegetacao]: mm * 10 }, lado.vegetacao)} />
      </div>
    ))}
    <CampoNumero rotulo="Canteiro central (mm)" valor={perfil.canteiro / 10} minimo={0} maximo={LIMITE_LARGURA_LATERAL / 10} onAlterar={mm => onAlterar({ canteiro: mm * 10 }, 'canteiro')} />
    <CampoSelecao rotulo="Linha entre os sentidos" valor={pintura.eixo} opcoes={EIXOS} onAlterar={eixo => onAlterar({ pintura: { ...pintura, eixo } })} />
    <CampoSelecao rotulo="Divisórias de faixa" valor={pintura.divisorias} opcoes={DIVISORIAS} onAlterar={divisorias => onAlterar({ pintura: { ...pintura, divisorias } })} />
    <CampoMarcacao rotulo="Linhas de borda" marcado={pintura.bordas} onAlterar={bordas => onAlterar({ pintura: { ...pintura, bordas } })} />
  </>;
}
