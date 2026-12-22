import { Image } from 'lucide-react';
import { BlocoPreferenciaImagem, type OpcaoImagem } from '@/components/imagens/BlocoPreferenciaImagem';
import type { DefinicaoPreferenciaImagem } from '@/components/imagens/usePreferenciaImagem';
import { LIMITES_FIGURA_LAUDO, PERFIL_FIGURA_LAUDO_PADRAO, perfilFiguraLaudoValido, LIMITES_PREVIA_EDITOR, PERFIL_PREVIA_EDITOR_PADRAO, perfilPreviaEditorValido, type PerfilFiguraLaudo, type PerfilPreviaEditor } from '@shared/types/imagem-laudo.types';
import { CONFIGURACAO_IMAGEM_IA_PADRAO, configuracaoImagemIaValida, type QualidadeImagemIa } from '@shared/types/ia.types';

const limiteLaudo = (perfil: PerfilFiguraLaudo) => `Até ${LIMITES_FIGURA_LAUDO[perfil].maiorLado} px · JPEG ${LIMITES_FIGURA_LAUDO[perfil].qualidadeJpeg}`;
const limitePrevia = (perfil: PerfilPreviaEditor) => `${LIMITES_PREVIA_EDITOR[perfil].minimo} a ${LIMITES_PREVIA_EDITOR[perfil].maximo} px`;

const opcoesLaudo: OpcaoImagem<PerfilFiguraLaudo>[] = [
  { valor: 'nitido', rotulo: 'Nítido', limite: limiteLaudo('nitido'), largura: 'w-32' },
  { valor: 'equilibrado', rotulo: 'Equilibrado', limite: limiteLaudo('equilibrado'), largura: 'w-[100px]' },
  { valor: 'compacto', rotulo: 'Compacto', limite: limiteLaudo('compacto'), largura: 'w-20' },
  { valor: 'maxima_economia', rotulo: 'Máxima economia', limite: limiteLaudo('maxima_economia'), largura: 'w-16' },
];

const opcoesPrevia: OpcaoImagem<PerfilPreviaEditor>[] = [
  { valor: 'nitido', rotulo: 'Nítido', limite: limitePrevia('nitido'), largura: 'w-32' },
  { valor: 'equilibrado', rotulo: 'Equilibrado', limite: limitePrevia('equilibrado'), largura: 'w-24' },
  { valor: 'economico', rotulo: 'Econômico', limite: limitePrevia('economico'), largura: 'w-16' },
];

const opcoesIa: OpcaoImagem<QualidadeImagemIa>[] = [
  { valor: 'original', rotulo: 'Original', limite: 'Arquivo local sem redução', largura: '' },
  { valor: 'alta', rotulo: 'Alta', limite: 'Até 1536 px', largura: 'w-32' },
  { valor: 'equilibrada', rotulo: 'Equilibrada', limite: 'Até 768 px', largura: 'w-16' },
  { valor: 'economica', rotulo: 'Econômica', limite: 'Até 512 px', largura: 'w-[43px]' },
  { valor: 'muito_economica', rotulo: 'Muito econômica', limite: 'Até 384 px · JPEG 60', largura: 'w-8' },
];

const definicaoLaudo: DefinicaoPreferenciaImagem<PerfilFiguraLaudo> = {
  chave: 'perfil_figura_laudo',
  padrao: PERFIL_FIGURA_LAUDO_PADRAO,
  interpretar: valor => (perfilFiguraLaudoValido(valor) ? valor : null),
  serializar: valor => valor,
  tipo: 'string',
  descricao: 'Perfil da figura do laudo e PDF',
};

const definicaoPrevia: DefinicaoPreferenciaImagem<PerfilPreviaEditor> = {
  chave: 'perfil_previa_editor',
  padrao: PERFIL_PREVIA_EDITOR_PADRAO,
  interpretar: valor => (perfilPreviaEditorValido(valor) ? valor : null),
  serializar: valor => valor,
  tipo: 'string',
  descricao: 'Perfil da prévia de imagens do editor',
};

const definicaoIa: DefinicaoPreferenciaImagem<QualidadeImagemIa> = {
  chave: 'qualidade_imagem_ia',
  padrao: CONFIGURACAO_IMAGEM_IA_PADRAO.qualidade,
  interpretar: valor => {
    if (typeof valor !== 'string') return null;
    try {
      const configuracao: unknown = JSON.parse(valor);
      return configuracaoImagemIaValida(configuracao) ? configuracao.qualidade : null;
    } catch {
      return null;
    }
  },
  serializar: qualidade => JSON.stringify({ versao: 1, qualidade }),
  tipo: 'json',
  descricao: 'Qualidade da imagem enviada para descrição por IA',
};

const notaComparacao = <p>Os desenhos comparam limites de dimensões; não simulam qualidade visual nem estimam o tamanho em MB. Imagens menores nunca são ampliadas.</p>;

export function ImagensPage() {
  return (
    <div className="container mx-auto space-y-6 p-4 md:p-6">
      <header className="flex items-center gap-3">
        <Image className="h-6 w-6 text-primary" />
        <h1 className="text-2xl md:text-3xl font-bold">Imagens</h1>
      </header>
      <BlocoPreferenciaImagem
        titulo="Figura do laudo e PDF"
        alcance="Afeta o laudo e o PDF"
        ajuda={<><p>Escolha a compactação das figuras inseridas no laudo.</p>{notaComparacao}</>}
        nome="o perfil da figura do laudo"
        rotuloGrupo="Perfil da figura do laudo"
        rotuloSalvar="Salvar perfil do laudo"
        opcoes={opcoesLaudo}
        definicao={definicaoLaudo}
        avisos={() => (
          <>
            <p>As fotos originais ficam disponíveis durante a elaboração e são descartadas ao concluir o laudo.</p>
            <p>Perfis mais econômicos podem reduzir detalhes em ampliações e na impressão.</p>
          </>
        )}
      />
      <BlocoPreferenciaImagem
        titulo="Prévia no editor"
        alcance="Só na tela"
        ajuda={<><p>Controla somente a imagem exibida durante a edição. Não altera a figura guardada nem o PDF.</p>{notaComparacao}</>}
        nome="a prévia do editor"
        rotuloGrupo="Perfil da prévia no editor"
        rotuloSalvar="Salvar prévia do editor"
        opcoes={opcoesPrevia}
        definicao={definicaoPrevia}
        avisos={perfil => <p>Limite atual: {LIMITES_PREVIA_EDITOR[perfil].minimo}–{LIMITES_PREVIA_EDITOR[perfil].maximo} px no maior lado.</p>}
      />
      <BlocoPreferenciaImagem
        titulo="Envio para IA"
        alcance="Só a cópia enviada"
        ajuda={<><p>Controla apenas a cópia enviada para descrição. Não altera o laudo nem o PDF.</p>{notaComparacao}</>}
        nome="a qualidade para IA"
        rotuloGrupo="Qualidade da imagem enviada para descrição"
        rotuloSalvar="Salvar qualidade para IA"
        opcoes={opcoesIa}
        definicao={definicaoIa}
      />
    </div>
  );
}
