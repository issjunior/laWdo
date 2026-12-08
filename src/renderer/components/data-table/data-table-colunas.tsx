import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import type { RowData } from "@tanstack/react-table"
import { GripVertical, Settings2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { type ColunaTabela, type TabelaDados, tituloColuna } from "./data-table-features"

interface ItemColunaProps<TData extends RowData> {
  coluna: ColunaTabela<TData>
}

function ItemColuna<TData extends RowData>({ coluna }: ItemColunaProps<TData>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: coluna.id })
  const titulo = tituloColuna(coluna)
  const idCampo = `coluna-visivel-${coluna.id}`
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-sm px-1 py-1 text-sm ${isDragging ? "relative z-10 bg-accent shadow-sm" : "hover:bg-accent/50"}`}>
      <button type="button" {...attributes} {...listeners} aria-label={`Mover coluna ${titulo}`}
        className="cursor-grab rounded-sm p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring active:cursor-grabbing">
        <GripVertical className="h-4 w-4" />
      </button>
      <Checkbox id={idCampo} checked={coluna.getIsVisible()} disabled={!coluna.getCanHide()}
        onCheckedChange={valor => coluna.toggleVisibility(valor === true)} />
      <label htmlFor={idCampo} className="min-w-0 flex-1 cursor-pointer truncate">{titulo}</label>
    </li>
  )
}

interface DataTableColunasProps<TData extends RowData> {
  table: TabelaDados<TData>
  ordemColunas: string[]
  onRestaurar: () => void
  className?: string
}

export function DataTableColunas<TData extends RowData>({ table, ordemColunas: ordemSalva, onRestaurar, className }: DataTableColunasProps<TData>) {
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const todas = table.getAllLeafColumns()
  const ordenadas = [
    ...ordemSalva.flatMap(id => todas.find(coluna => coluna.id === id) ?? []),
    ...todas.filter(coluna => !ordemSalva.includes(coluna.id)),
  ]
  const ocultaveis = ordenadas.filter(coluna => coluna.getCanHide())
  const todasVisiveis = ocultaveis.every(coluna => coluna.getIsVisible())

  const aoSoltar = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = ordenadas.map(coluna => coluna.id)
    table.setColumnOrder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={className}>
          <Settings2 className="mr-2 h-4 w-4" />
          Colunas
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-2">
        <p className="px-1 pb-1 text-sm font-semibold">Colunas</p>
        <p className="px-1 pb-2 text-xs text-muted-foreground">Marque para exibir e arraste para reordenar.</p>
        <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={aoSoltar}>
          <SortableContext items={ordenadas.map(coluna => coluna.id)} strategy={verticalListSortingStrategy}>
            <ul aria-label="Colunas da tabela" className="max-h-72 overflow-y-auto">
              {ordenadas.map(coluna => <ItemColuna key={coluna.id} coluna={coluna} />)}
            </ul>
          </SortableContext>
        </DndContext>
        <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2">
          <Button variant="ghost" size="sm" disabled={todasVisiveis}
            onClick={() => ocultaveis.forEach(coluna => coluna.toggleVisibility(true))}>
            Mostrar todas
          </Button>
          <Button variant="ghost" size="sm" onClick={onRestaurar}>Restaurar padrão</Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
