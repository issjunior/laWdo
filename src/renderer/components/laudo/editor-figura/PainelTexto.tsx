import { useEffect, useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { resultadoParaFoto } from '@/features/figuras/edicao/geometria';
import type { EdicaoFigura } from '@/features/figuras/edicao/useEdicaoFigura';
import { LIMITE_TEXTOS_FIGURA, type TextoFigura } from '@shared/types/imagem-laudo.types';
import { SeletorCor, SeletorTamanho } from './SeletoresAnotacao';

export function PainelTexto({ edicao, selecionadoId, onSelecionar }: { edicao: EdicaoFigura; selecionadoId: string | null; onSelecionar: (id: string | null) => void }) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const focarNovo = useRef(false);
  const textos = edicao.ajustes.textos ?? [];
  const selecionado = textos.find(texto => texto.id === selecionadoId);

  useEffect(() => {
    if (!focarNovo.current || !selecionadoId) return;
    focarNovo.current = false;
    campo.current?.focus();
    campo.current?.select();
  }, [selecionadoId]);

  const adicionar = () => {
    const { foto } = edicao;
    if (!foto || textos.length >= LIMITE_TEXTOS_FIGURA) return;
    const id = crypto.randomUUID();
    focarNovo.current = true;
    edicao.alterar(atual => ({ ...atual, textos: [...(atual.textos ?? []), {
      id, conteudo: 'Novo texto', ...resultadoParaFoto({ x: 50, y: 50 }, atual, foto), referencia: 'imagem', tamanho: 'medio', cor: 'branco',
    }] }));
    onSelecionar(id);
  };
  const atualizar = (id: string, mudanca: Partial<Omit<TextoFigura, 'id'>>, chave: string | null = null) => {
    edicao.alterar(atual => ({ ...atual, textos: atual.textos?.map(texto => texto.id === id ? { ...texto, ...mudanca } : texto) }), chave);
  };

  return <div className="space-y-4">
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" size="sm" onClick={adicionar} disabled={textos.length >= LIMITE_TEXTOS_FIGURA || !edicao.foto}><Plus className="size-4" />Adicionar texto</Button>
      <span className="text-xs text-muted-foreground">{textos.length}/{LIMITE_TEXTOS_FIGURA} textos</span>
    </div>
    {textos.length > 0 && <div className="flex flex-wrap gap-1.5">
      {textos.map((texto, indice) => <Button key={texto.id} type="button" size="sm" variant={selecionadoId === texto.id ? 'secondary' : 'ghost'} aria-pressed={selecionadoId === texto.id}
        onClick={() => onSelecionar(texto.id)}>Texto {indice + 1}</Button>)}
    </div>}
    {selecionado ? <>
      <label className="grid gap-1 text-sm">Conteúdo do texto
        <Textarea ref={campo} maxLength={500} rows={3} value={selecionado.conteudo} onBlur={edicao.encerrarPasso}
          onChange={evento => atualizar(selecionado.id, { conteudo: evento.target.value }, `conteudo-${selecionado.id}`)} />
        <span className="text-xs text-muted-foreground">{selecionado.conteudo.length}/500 caracteres</span>
      </label>
      <SeletorCor valor={selecionado.cor} onAlterar={cor => atualizar(selecionado.id, { cor })} />
      <SeletorTamanho valor={selecionado.tamanho} onAlterar={tamanho => atualizar(selecionado.id, { tamanho })} />
      <Button type="button" variant="ghost" size="sm" onClick={() => {
        edicao.alterar(atual => ({ ...atual, textos: atual.textos?.filter(texto => texto.id !== selecionado.id) }));
        onSelecionar(null);
      }}><Trash2 className="size-4" />Excluir texto</Button>
    </> : <p className="text-sm text-muted-foreground">Adicione um texto ou clique em um já existente na foto. Arraste para posicionar ou use as setas do teclado.</p>}
  </div>;
}
