import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { desfazer, iniciarHistorico, refazer, registrar, type Historico } from '@/lib/historico';
import type { AjustesFigura, TomFigura } from '@shared/types/imagem-laudo.types';
import { CORTE_INTEIRO, criarAjustesIniciais, dimensoesQuadro, normalizarAnguloFigura, type DimensoesFigura } from './geometria';
import {
  ancorarTextosNaFoto, carregarImagemFigura, desenharAnotacoesFigura, enxugarAjustes, gerarFiguraEditada, liberarCanvas, renderizarFigura,
  type AreaTextoFigura,
} from './renderizacao';
import { desenharTomFigura, tomNeutro } from './tom';

export type FerramentaFigura = 'ajustar' | 'tom' | 'marcacoes' | 'texto';

const LADO_PREVIA = 1280;
const LADO_PREVIA_AMPLIADA = 2560;
const AJUSTES_INICIAIS = criarAjustesIniciais();

interface CamadasPrevia {
  foto: HTMLCanvasElement;
  comTom: HTMLCanvasElement | null;
  /** Tom já aplicado em `comTom`; `null` quando a camada precisa ser refeita. */
  tom: TomFigura | null;
}

function reduzirFigura(imagem: HTMLImageElement, limite: number, destino: HTMLCanvasElement): void {
  const escala = Math.min(1, limite / Math.max(imagem.width, imagem.height));
  destino.width = Math.max(1, Math.round(imagem.width * escala));
  destino.height = Math.max(1, Math.round(imagem.height * escala));
  const contexto = destino.getContext('2d');
  if (!contexto) throw new Error('Não foi possível editar a figura.');
  contexto.imageSmoothingQuality = 'high';
  contexto.drawImage(imagem, 0, 0, destino.width, destino.height);
}

export function useEdicaoFigura({ origem, ajustesIniciais, ferramenta, ampliada, verOriginal }: {
  origem: string;
  ajustesIniciais?: AjustesFigura;
  ferramenta: FerramentaFigura;
  ampliada: boolean;
  verOriginal: boolean;
}) {
  const [historico, setHistorico] = useState<Historico<AjustesFigura>>(() => iniciarHistorico(ajustesIniciais ?? AJUSTES_INICIAIS));
  const [imagem, setImagem] = useState<HTMLImageElement | null>(null);
  const [tela, setTela] = useState<HTMLCanvasElement | null>(null);
  const [erro, setErro] = useState('');
  const [previa, setPrevia] = useState<DimensoesFigura & { areas: AreaTextoFigura[] } | null>(null);
  const [partida, setPartida] = useState('');
  /** Uma entrada por lado máximo da prévia. */
  const camadas = useRef(new Map<number, CamadasPrevia>());
  const ajustes = historico.presente;

  useEffect(() => {
    let ativo = true;
    const guardadas = camadas.current;
    setImagem(null);
    setPrevia(null);
    setErro('');
    void carregarImagemFigura(origem).then(carregada => {
      if (!ativo) return;
      const iniciais = ajustesIniciais ?? AJUSTES_INICIAIS;
      const prontos = ancorarTextosNaFoto({ ...iniciais, angulo: normalizarAnguloFigura(iniciais.angulo) }, { largura: carregada.width, altura: carregada.height });
      setHistorico(iniciarHistorico(prontos));
      setPartida(JSON.stringify(enxugarAjustes(prontos)));
      setImagem(carregada);
    }).catch(() => { if (ativo) setErro('Não foi possível carregar a imagem. Feche o editor e tente novamente.'); });
    return () => {
      ativo = false;
      guardadas.forEach(({ foto, comTom }) => { liberarCanvas(foto); liberarCanvas(comTom); });
      guardadas.clear();
    };
  }, [origem, ajustesIniciais]);

  const { angulo, espelharHorizontal, espelharVertical, marcacoes, textos, tom } = ajustes;
  // Ao ajustar, a foto aparece inteira sob a seleção; mover o recorte não a redesenha.
  const corte = ferramenta === 'ajustar' ? CORTE_INTEIRO : ajustes.corte;
  const ajustesPrevia = useMemo<AjustesFigura>(
    () => ({ angulo, espelharHorizontal, espelharVertical, corte, marcacoes, textos }),
    [angulo, espelharHorizontal, espelharVertical, corte, marcacoes, textos],
  );
  // Enquanto um controle de luz e cor se move, a prévia ampliada usa a versão menor, para acompanhar o gesto.
  const ajustandoTom = historico.chave?.startsWith('tom-') ?? false;
  const limite = ampliada && !ajustandoTom ? LADO_PREVIA_AMPLIADA : LADO_PREVIA;

  useEffect(() => {
    if (!imagem || !tela) return;
    const quadro = requestAnimationFrame(() => {
      try {
        let atual = camadas.current.get(limite);
        if (!atual) {
          atual = { foto: document.createElement('canvas'), comTom: null, tom: null };
          reduzirFigura(imagem, limite, atual.foto);
          camadas.current.set(limite, atual);
        }
        let base = atual.foto;
        if (!verOriginal && tom && !tomNeutro(tom)) {
          atual.comTom ??= document.createElement('canvas');
          if (atual.tom !== tom) {
            desenharTomFigura(atual.foto, tom, atual.comTom);
            atual.tom = tom;
          }
          base = atual.comTom;
        }
        renderizarFigura(base, ajustesPrevia, undefined, tela);
        const areas = verOriginal ? [] : desenharAnotacoesFigura(tela, ajustesPrevia, { largura: imagem.width, altura: imagem.height });
        setPrevia(anterior => anterior && areas.length === 0 && anterior.areas.length === 0 && anterior.largura === tela.width && anterior.altura === tela.height
          ? anterior : { largura: tela.width, altura: tela.height, areas });
      } catch { setErro('Não foi possível mostrar a prévia. Desfaça a última alteração ou feche o editor.'); }
    });
    return () => cancelAnimationFrame(quadro);
  }, [imagem, tela, ajustesPrevia, tom, limite, verOriginal]);

  /** Alterações seguidas com a mesma chave formam um só passo até `encerrarPasso`. */
  const alterar = useCallback((mudar: (atual: AjustesFigura) => AjustesFigura, chave: string | null = null) => {
    setHistorico(atual => registrar(atual, mudar(atual.presente), chave));
  }, []);
  /** Como `alterar`, mas calcula sempre a partir do início do passo, para que um arraste não acumule arredondamentos. */
  const alterarDesdeInicio = useCallback((mudar: (inicio: AjustesFigura) => AjustesFigura, chave: string) => {
    setHistorico(atual => registrar(atual, mudar(atual.chave === chave ? atual.passado.at(-1) ?? atual.presente : atual.presente), chave));
  }, []);
  const encerrarPasso = useCallback(() => { setHistorico(atual => atual.chave ? { ...atual, chave: null } : atual); }, []);
  const cancelarPasso = useCallback(() => { setHistorico(atual => atual.chave ? { ...desfazer(atual), futuro: [] } : atual); }, []);

  const foto = useMemo(() => imagem ? { largura: imagem.width, altura: imagem.height } : null, [imagem]);
  const quadro = foto ? dimensoesQuadro(foto, angulo) : null;

  return {
    ajustes, foto, previa, erro, setTela, alterar, alterarDesdeInicio, encerrarPasso, cancelarPasso,
    /** Tamanho, em pixels, da foto inteira já girada. */
    quadro,
    alterado: partida !== '' && JSON.stringify(enxugarAjustes(ajustes)) !== partida,
    restaurar: () => alterar(atual => criarAjustesIniciais(atual.tratamentosAnteriores)),
    podeDesfazer: historico.passado.length > 0,
    podeRefazer: historico.futuro.length > 0,
    desfazer: () => setHistorico(desfazer),
    refazer: () => setHistorico(refazer),
    gerarResultado: async () => {
      if (!imagem) throw new Error('Aguarde o carregamento da imagem.');
      const finais = enxugarAjustes(ajustes);
      return { dataUri: await gerarFiguraEditada(imagem, origem, finais), ajustes: finais };
    },
  };
}

export type EdicaoFigura = ReturnType<typeof useEdicaoFigura>;
