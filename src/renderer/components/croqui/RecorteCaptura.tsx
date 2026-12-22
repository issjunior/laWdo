import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { TelaCapturada } from '@shared/types/croqui.types';
import { codificarImagem, type ImagemImportada } from './fundo';

const LARGURA_PREVIA = 1600;

interface Selecao { x: number; y: number; largura: number; altura: number }

/**
 * Recorte de uma captura de tela. A tela inteira existe apenas neste componente e é descartada ao
 * fechar; somente a região confirmada segue para o projeto.
 */
export function RecorteCaptura({ telas, onRecortar, onCancelar }: {
  telas: TelaCapturada[]; onRecortar: (imagem: ImagemImportada) => void; onCancelar: () => void;
}) {
  const [indice, setIndice] = useState(0);
  const [imagem, setImagem] = useState<ImageBitmap | null>(null);
  const [selecao, setSelecao] = useState<Selecao | null>(null);
  const [tela, setTela] = useState<HTMLCanvasElement | null>(null);
  const origemRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let ativo = true;
    let carregada: ImageBitmap | null = null;
    setImagem(null);
    setSelecao(null);
    createImageBitmap(new Blob([new Uint8Array(telas[indice].imagem)], { type: 'image/png' })).then(bitmap => {
      if (!ativo) { bitmap.close(); return; }
      carregada = bitmap;
      setImagem(bitmap);
    }).catch(() => toast.error('Não foi possível ler a captura. Cancele e tente novamente.'));
    return () => { ativo = false; carregada?.close(); };
  }, [telas, indice]);

  // O canvas guarda a prévia reduzida; o recorte é feito sobre a captura em tamanho original.
  useEffect(() => {
    if (!tela || !imagem) return;
    const contexto = tela.getContext('2d');
    if (!contexto) return;
    const fator = Math.min(1, LARGURA_PREVIA / imagem.width);
    const largura = Math.round(imagem.width * fator);
    const altura = Math.round(imagem.height * fator);
    if (tela.width !== largura || tela.height !== altura) {
      tela.width = largura;
      tela.height = altura;
    }
    contexto.drawImage(imagem, 0, 0, largura, altura);
    if (!selecao) return;
    contexto.fillStyle = 'rgba(0, 0, 0, 0.55)';
    contexto.beginPath();
    contexto.rect(0, 0, largura, altura);
    contexto.rect(selecao.x, selecao.y, selecao.largura, selecao.altura);
    contexto.fill('evenodd');
    contexto.strokeStyle = '#f97316';
    contexto.lineWidth = 3;
    contexto.strokeRect(selecao.x, selecao.y, selecao.largura, selecao.altura);
  }, [tela, imagem, selecao]);

  const ponto = (evento: PointerEvent<HTMLCanvasElement>) => {
    const caixa = evento.currentTarget.getBoundingClientRect();
    const dentro = (valor: number, maximo: number) => Math.min(maximo, Math.max(0, valor));
    const { width, height } = evento.currentTarget;
    return {
      x: dentro((evento.clientX - caixa.left) * width / caixa.width, width),
      y: dentro((evento.clientY - caixa.top) * height / caixa.height, height),
    };
  };

  const marcar = (evento: PointerEvent<HTMLCanvasElement>) => {
    const origem = origemRef.current;
    if (!origem) return;
    const atual = ponto(evento);
    setSelecao({
      x: Math.min(origem.x, atual.x), y: Math.min(origem.y, atual.y),
      largura: Math.abs(atual.x - origem.x), altura: Math.abs(atual.y - origem.y),
    });
  };

  const confirmar = async (regiao: Selecao | null) => {
    if (!imagem || !tela) return;
    const fator = imagem.width / tela.width;
    const area = regiao
      ? { x: regiao.x * fator, y: regiao.y * fator, largura: regiao.largura * fator, altura: regiao.altura * fator }
      : { x: 0, y: 0, largura: imagem.width, altura: imagem.height };
    const recorte = document.createElement('canvas');
    recorte.width = Math.max(1, Math.round(area.largura));
    recorte.height = Math.max(1, Math.round(area.altura));
    recorte.getContext('2d')?.drawImage(imagem, area.x, area.y, area.largura, area.altura, 0, 0, recorte.width, recorte.height);
    try {
      onRecortar(await codificarImagem(recorte, recorte.width, recorte.height));
    } catch (erro: unknown) {
      toast.error(erro instanceof Error ? erro.message : 'Erro inesperado');
    }
  };

  const selecaoValida = Boolean(selecao && selecao.largura >= 24 && selecao.altura >= 24);

  return (
    <Dialog open onOpenChange={aberto => { if (!aberto) onCancelar(); }}>
      <DialogContent className="max-w-[92vw]">
        <DialogHeader>
          <DialogTitle>Selecionar a região capturada</DialogTitle>
          <DialogDescription>Arraste sobre a área desejada e mantenha visíveis os créditos do mapa. O restante da tela é descartado.</DialogDescription>
        </DialogHeader>
        {telas.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {telas.map((item, i) => (
              <Button key={item.nome} type="button" size="sm" variant={i === indice ? 'default' : 'outline'} aria-pressed={i === indice} onClick={() => setIndice(i)}>{item.nome}</Button>
            ))}
          </div>
        )}
        <div className="flex justify-center">
          <canvas
            ref={setTela}
            aria-label="Captura da tela"
            className="max-h-[62vh] max-w-full cursor-crosshair touch-none border"
            onPointerDown={evento => {
              evento.currentTarget.setPointerCapture(evento.pointerId);
              origemRef.current = ponto(evento);
              setSelecao(null);
            }}
            onPointerMove={marcar}
            onPointerUp={evento => { marcar(evento); origemRef.current = null; }}
          />
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onCancelar}>Cancelar</Button>
          <Button type="button" variant="outline" disabled={!imagem} onClick={() => { void confirmar(null); }}>Usar a tela inteira</Button>
          <Button type="button" disabled={!imagem || !selecaoValida} onClick={() => { void confirmar(selecao); }}>Usar seleção</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
