import { useState } from 'react';
import { ArrowDownToLine, Check, Copy, Pencil, TextCursorInput } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { DestinoDescricaoIa } from '@shared/types/ia-figuras.types';

interface Props {
  texto: string;
  limiteExcedido?: number;
  onCopiar: (texto: string) => void;
  onInserir?: (destino: DestinoDescricaoIa, texto: string) => void;
  /** Destino já usado: os dois botões ficam bloqueados para o texto não entrar duas vezes. */
  inserida?: DestinoDescricaoIa;
  onLiberar?: () => void;
}

/** Descrição de figura: nada entra no laudo sem um destino escolhido pelo perito. */
export function PropostaDescricaoFigura({ texto, limiteExcedido, onCopiar, onInserir, inserida, onLiberar }: Props) {
  const [editado, setEditado] = useState(texto);
  const [editando, setEditando] = useState(false);
  const vazio = !editado.trim();

  return (
    <div className="space-y-2">
      {editando
        ? <Textarea aria-label="Editar descrição" rows={6} className="bg-background text-sm" value={editado} onChange={evento => setEditado(evento.target.value)} />
        : <div className="break-words whitespace-pre-wrap [overflow-wrap:anywhere]">{editado}</div>}
      {limiteExcedido !== undefined && (
        <p className="border-t border-border/60 pt-2 text-xs text-muted-foreground">
          Passou do limite de {limiteExcedido} palavras mesmo após a correção. Revise antes de usar.
        </p>
      )}
      <div className="grid grid-cols-2 gap-1">
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 px-2 text-xs" disabled={vazio} onClick={() => onCopiar(editado.trim())}>
          <Copy className="size-3" />Copiar
        </Button>
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 px-2 text-xs" disabled={editando && vazio} onClick={() => setEditando(atual => !atual)}>
          <Pencil className="size-3" />{editando ? 'Concluir edição' : 'Editar'}
        </Button>
        {onInserir && (
          <>
            {/* mousedown preservado: o clique não pode tirar o foco do ponto escolhido no editor. */}
            <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 px-2 text-xs" disabled={vazio || Boolean(inserida)} onMouseDown={evento => evento.preventDefault()} onClick={() => onInserir('cursor', editado)}>
              {inserida === 'cursor' ? <><Check className="size-3" />Inserida no cursor</> : <><TextCursorInput className="size-3" />Inserir no cursor</>}
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 px-2 text-xs" disabled={vazio || Boolean(inserida)} onClick={() => onInserir('abaixo', editado)}>
              {inserida === 'abaixo' ? <><Check className="size-3" />Inserida abaixo</> : <><ArrowDownToLine className="size-3" />Abaixo da figura</>}
            </Button>
          </>
        )}
      </div>
      {inserida && onLiberar && (
        <p className="text-xs text-muted-foreground">
          Já inserida no laudo. Se você desfez,{' '}
          <Button type="button" variant="link" className="h-auto p-0 text-xs" onClick={onLiberar}>libere a inserção</Button>.
        </p>
      )}
    </div>
  );
}
