import * as React from "react"
import { z } from "zod"
import { createPortal } from "react-dom"
import {
  ColumnFiltersState,
  type ColumnOrderState,
  type ColumnSizingState,
  ColumnVisibilityState,
  type RowData,
  RowPinningState,
  SortingState,
  flexRender,
  useTable,
} from "@tanstack/react-table"
import { Pin, PinOff, Search } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { DataTablePagination } from "./data-table-pagination"
import { DataTableColunas } from "./data-table-colunas"
import {
  type DefinicaoColunaTabela,
  recursosTabela,
  tituloColuna,
} from "./data-table-features"

interface DataTableProps<TData extends RowData> {
  columns: DefinicaoColunaTabela<TData>[]
  data: TData[]
  /** Coluna a ser usada para o filtro global de busca (ex: "numero" ou "rep_numero") */
  searchColumn?: string
  /** Placeholder do campo de busca */
  searchPlaceholder?: string
  /** Visibilidade inicial das colunas (colunas com false iniciam ocultas) */
  initialColumnVisibility?: ColumnVisibilityState
  /** Oculta o campo de busca global */
  hideSearch?: boolean
  /** Ordenação inicial [{ id: "coluna", desc: true/false }] */
  defaultSorting?: SortingState
  /** Habilita row pinning (fixar linhas no topo/base) com botão Pin/PinOff por linha */
  enableRowPinning?: boolean
  /** Identificador estável da linha; com chavePreferencias, também preserva as linhas fixadas. */
  obterIdLinha?: (linha: TData) => string
  chavePreferencias?: string
  densidade?: "compacta" | "confortavel"
  preencherAltura?: boolean
  fixarPrimeiraColuna?: boolean
  /**
   * Larguras proporcionais à área disponível, a partir do `size` de cada coluna,
   * com ajuste por arraste na borda do cabeçalho.
   */
  colunasAjustaveis?: boolean
  /** Elemento externo onde o controle de colunas deve aparecer */
  destinoControleColunas?: HTMLElement | null
  tamanhoPaginaFixo?: number
  chaveReinicioPagina?: string
}

const LARGURA_MINIMA_COLUNA_PX = 64
const LARGURA_COLUNA_FIXACAO_PX = 40

const esquemaPreferencias = z.object({
  ordenacao: z.array(z.object({ id: z.string(), desc: z.boolean() })),
  visibilidade: z.record(z.string(), z.boolean()),
  ordemColunas: z.array(z.string()).optional(),
  larguras: z.record(z.string(), z.number().positive()).optional(),
  linhasFixadas: z.array(z.string()).max(100).optional(),
})

// Com a coluna de fixação, ela e a primeira coluna de dados ficam presas à esquerda.
const classesPrimeiraColunaFixa = "min-w-[54rem] [&_td:first-child]:sticky [&_td:first-child]:left-0 [&_td:first-child]:z-10 [&_td:first-child]:bg-card [&_td:first-child]:transition-colors [&_tr:hover_td:first-child]:bg-[color-mix(in_srgb,hsl(var(--muted))_50%,hsl(var(--card)))] [&_tr[data-state=selected]_td:first-child]:bg-muted [&_th:first-child]:left-0 [&_th:first-child]:z-30"
const classesDuasColunasFixas = "min-w-[54rem] [&_td:nth-child(-n+2)]:sticky [&_td:first-child]:left-0 [&_td:nth-child(2)]:left-10 [&_td:nth-child(-n+2)]:z-10 [&_td:nth-child(-n+2)]:bg-card [&_td:nth-child(-n+2)]:transition-colors [&_tr:hover_td:nth-child(-n+2)]:bg-[color-mix(in_srgb,hsl(var(--muted))_50%,hsl(var(--card)))] [&_tr[data-state=selected]_td:nth-child(-n+2)]:bg-muted [&_th:first-child]:left-0 [&_th:nth-child(2)]:left-10 [&_th:nth-child(-n+2)]:z-30"

export function DataTable<TData extends RowData>({
  columns,
  data,
  searchColumn: _searchColumn = "numero",
  searchPlaceholder = "Buscar...",
  initialColumnVisibility = {},
  hideSearch = false,
  defaultSorting = [],
  enableRowPinning = false,
  obterIdLinha,
  chavePreferencias,
  densidade = "confortavel",
  preencherAltura = false,
  fixarPrimeiraColuna = false,
  colunasAjustaveis = false,
  destinoControleColunas = null,
  tamanhoPaginaFixo,
  chaveReinicioPagina,
}: DataTableProps<TData>) {
  const [preferencias] = React.useState(() => {
    if (!chavePreferencias) return null
    try {
      const salvo: unknown = JSON.parse(localStorage.getItem(chavePreferencias) ?? "null")
      const validacao = esquemaPreferencias.safeParse(salvo)
      if (!validacao.success || validacao.data.ordenacao.length > columns.length) return null
      const colunasPermitidas = new Map(columns.map(coluna => [
        coluna.id ?? ("accessorKey" in coluna ? String(coluna.accessorKey) : ""), coluna,
      ]))
      const ordenacao = validacao.data.ordenacao.filter(item => colunasPermitidas.has(item.id))
      const visibilidade = Object.fromEntries(Object.entries(validacao.data.visibilidade).filter(([id]) =>
        colunasPermitidas.has(id) && colunasPermitidas.get(id)?.enableHiding !== false
      ))
      return {
        ordenacao: validacao.data.ordenacao.length > 0 && ordenacao.length === 0 ? defaultSorting : ordenacao,
        visibilidade: { ...initialColumnVisibility, ...visibilidade },
        ordemColunas: (validacao.data.ordemColunas ?? []).filter(id => colunasPermitidas.has(id)),
        larguras: Object.fromEntries(Object.entries(validacao.data.larguras ?? {}).filter(([id]) => colunasPermitidas.has(id))),
        linhasFixadas: obterIdLinha ? validacao.data.linhasFixadas ?? [] : [],
      }
    } catch {
      return null
    }
  })
  const [sorting, setSorting] = React.useState<SortingState>(preferencias?.ordenacao ?? defaultSorting)
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([])
  const [columnVisibility, setColumnVisibility] = React.useState<ColumnVisibilityState>(preferencias?.visibilidade ?? initialColumnVisibility)
  const [columnOrder, setColumnOrder] = React.useState<ColumnOrderState>(preferencias?.ordemColunas ?? [])
  const [columnSizing, setColumnSizing] = React.useState<ColumnSizingState>(preferencias?.larguras ?? {})
  const [globalFilter, setGlobalFilter] = React.useState("")
  const [rowPinning, setRowPinning] = React.useState<RowPinningState>({ top: preferencias?.linhasFixadas ?? [], bottom: [] })
  const chaveReinicioAnterior = React.useRef(chaveReinicioPagina)
  const tabelaRef = React.useRef<HTMLTableElement>(null)
  const arraste = React.useRef<{ x: number; fator: number; colunaId: string; vizinhaId: string; inicio: number; inicioVizinha: number; minimo: number } | null>(null)
  const preservarFixadas = Boolean(chavePreferencias && obterIdLinha)
  const [larguraTabela, setLarguraTabela] = React.useState(0)

  // O Chromium ignora em <col> larguras que misturam porcentagem e medida fixa;
  // por isso a largura real da tabela é medida e as colunas recebem pixels.
  React.useEffect(() => {
    const tabela = tabelaRef.current
    if (!colunasAjustaveis || !tabela || typeof ResizeObserver === "undefined") return
    const observador = new ResizeObserver(() => setLarguraTabela(tabela.getBoundingClientRect().width))
    observador.observe(tabela)
    setLarguraTabela(tabela.getBoundingClientRect().width)
    return () => observador.disconnect()
  }, [colunasAjustaveis])

  React.useEffect(() => {
    if (!chavePreferencias) return
    try {
      localStorage.setItem(chavePreferencias, JSON.stringify({
        ordenacao: sorting,
        visibilidade: columnVisibility,
        ordemColunas: columnOrder,
        larguras: columnSizing,
        ...(preservarFixadas ? { linhasFixadas: rowPinning.top ?? [] } : {}),
      }))
    } catch {
      // O armazenamento indisponível não impede o uso da tabela na sessão atual.
    }
  }, [chavePreferencias, sorting, columnVisibility, columnOrder, columnSizing, preservarFixadas, rowPinning])

  const table = useTable({
    features: recursosTabela,
    data,
    columns,
    ...(obterIdLinha ? { getRowId: (linha: TData) => obterIdLinha(linha) } : {}),
    initialState: tamanhoPaginaFixo ? { pagination: { pageIndex: 0, pageSize: tamanhoPaginaFixo } } : undefined,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnOrderChange: setColumnOrder,
    onColumnSizingChange: setColumnSizing,
    onGlobalFilterChange: setGlobalFilter,
    onRowPinningChange: setRowPinning,
    enableRowPinning,
    keepPinnedRows: true,
    globalFilterFn: "incluiTexto",
    defaultColumn: {
      sortFn: "alfanumerico",
    },
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      columnOrder,
      columnSizing,
      globalFilter,
      rowPinning,
    },
  })

  React.useEffect(() => {
    if (chaveReinicioPagina !== undefined && chaveReinicioAnterior.current !== chaveReinicioPagina) {
      chaveReinicioAnterior.current = chaveReinicioPagina
      table.setPageIndex(0)
    }
  }, [chaveReinicioPagina, table])

  const restaurarColunas = () => {
    setColumnVisibility(initialColumnVisibility)
    setColumnOrder([])
    setColumnSizing({})
  }

  const colunasVisiveis = table.getVisibleLeafColumns()
  const totalColunas = colunasVisiveis.length + (enableRowPinning ? 1 : 0)
  const somaLarguras = colunasVisiveis.reduce((soma, coluna) => soma + coluna.getSize(), 0)

  // Os tamanhos são pesos relativos: o arraste transfere largura entre a coluna e a vizinha,
  // mantendo a tabela ajustada à área disponível em qualquer tamanho de tela.
  const iniciarArraste = (evento: React.PointerEvent<HTMLDivElement>, indice: number) => {
    const largura = (tabelaRef.current?.getBoundingClientRect().width ?? 0) - (enableRowPinning ? LARGURA_COLUNA_FIXACAO_PX : 0)
    const coluna = colunasVisiveis[indice]
    const vizinha = colunasVisiveis[indice + 1]
    if (largura <= 0 || !coluna || !vizinha) return
    evento.preventDefault()
    evento.currentTarget.setPointerCapture(evento.pointerId)
    const fator = somaLarguras / largura
    arraste.current = {
      x: evento.clientX, fator, colunaId: coluna.id, vizinhaId: vizinha.id,
      inicio: coluna.getSize(), inicioVizinha: vizinha.getSize(), minimo: LARGURA_MINIMA_COLUNA_PX * fator,
    }
  }

  const ajustarLargura = (colunaId: string, vizinhaId: string, inicio: number, inicioVizinha: number, deslocamento: number, minimo: number) => {
    const delta = Math.min(Math.max(deslocamento, minimo - inicio), inicioVizinha - minimo)
    setColumnSizing(anterior => ({ ...anterior, [colunaId]: inicio + delta, [vizinhaId]: inicioVizinha - delta }))
  }

  const moverArraste = (evento: React.PointerEvent<HTMLDivElement>) => {
    const atual = arraste.current
    if (!atual) return
    ajustarLargura(atual.colunaId, atual.vizinhaId, atual.inicio, atual.inicioVizinha, (evento.clientX - atual.x) * atual.fator, atual.minimo)
  }

  const ajustarPeloTeclado = (evento: React.KeyboardEvent<HTMLDivElement>, indice: number) => {
    if (evento.key !== "ArrowLeft" && evento.key !== "ArrowRight") return
    const coluna = colunasVisiveis[indice]
    const vizinha = colunasVisiveis[indice + 1]
    const largura = tabelaRef.current?.getBoundingClientRect().width
    if (!coluna || !vizinha) return
    evento.preventDefault()
    const passo = somaLarguras * 0.02
    const minimo = largura ? LARGURA_MINIMA_COLUNA_PX * (somaLarguras / largura) : 0
    ajustarLargura(coluna.id, vizinha.id, coluna.getSize(), vizinha.getSize(), evento.key === "ArrowRight" ? passo : -passo, minimo)
  }

  const larguraColuna = (tamanho: number) => {
    const fracao = somaLarguras > 0 ? tamanho / somaLarguras : 0
    const disponivel = larguraTabela - (enableRowPinning ? LARGURA_COLUNA_FIXACAO_PX : 0)
    return larguraTabela > 0 ? `${Math.floor(disponivel * fracao)}px` : `${fracao * 100}%`
  }

  const controleColunas = (
    <DataTableColunas table={table} ordemColunas={columnOrder} onRestaurar={restaurarColunas} className={destinoControleColunas ? undefined : "ml-auto"} />
  )

  const renderizarLinha = (row: ReturnType<typeof table.getRowModel>["rows"][number], regiao: "topo" | "centro" | "base") => (
    <TableRow
      key={row.id}
      data-state={row.getIsSelected() && "selected"}
      className={regiao === "topo" ? "group bg-muted/50 border-b-2 border-primary/20"
        : regiao === "base" ? "group bg-muted/50 border-t-2 border-primary/20" : "group"}
    >
      {enableRowPinning && (
        <TableCell className="w-10">
          {regiao === "centro" ? (
            <Button variant="ghost" size="icon"
              className="h-6 w-6 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
              onClick={() => row.pin("top")} title="Fixar no topo" aria-label="Fixar linha no topo">
              <Pin size={12} className="text-muted-foreground" />
            </Button>
          ) : (
            <Button variant="ghost" size="icon" className="h-6 w-6"
              onClick={() => row.pin(false)} title="Remover fixação" aria-label="Remover fixação da linha">
              <PinOff size={12} className="text-primary" />
            </Button>
          )}
        </TableCell>
      )}
      {row.getVisibleCells().map((cell) => (
        <TableCell key={cell.id} className={colunasAjustaveis ? "break-words" : undefined}>
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </TableCell>
      ))}
    </TableRow>
  )

  return (
    <div data-densidade={densidade} className={preencherAltura ? "flex min-h-0 min-w-0 flex-1 flex-col gap-2" : "space-y-4"}>
      {(!hideSearch || !destinoControleColunas) && (
        <div className="flex shrink-0 items-center gap-3">
          {!hideSearch && (
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={searchPlaceholder}
                value={globalFilter ?? ""}
                onChange={(event) => setGlobalFilter(String(event.target.value))}
                className="pl-8"
              />
            </div>
          )}
          {!destinoControleColunas && controleColunas}
        </div>
      )}
      {destinoControleColunas && createPortal(controleColunas, destinoControleColunas)}

      {/* Tabela */}
      <div className={preencherAltura ? "min-h-0 flex-1 overflow-hidden rounded-md border" : "rounded-md border"}>
        <Table ref={tabelaRef} containerClassName={preencherAltura ? "h-full overscroll-contain" : undefined}
          className={[
            densidade === "compacta" ? "[&_td]:px-3 [&_td]:py-2 [&_th]:h-9 [&_th]:px-3" : "",
            colunasAjustaveis ? "table-fixed" : "",
            fixarPrimeiraColuna ? (enableRowPinning ? classesDuasColunasFixas : classesPrimeiraColunaFixa) : "",
          ].join(" ")}>
          {colunasAjustaveis && (
            <colgroup>
              {enableRowPinning && <col className="w-10" />}
              {/* Largura calculada em tempo de execução a partir das proporções das colunas. */}
              {colunasVisiveis.map(coluna => <col key={coluna.id} style={{ width: larguraColuna(coluna.getSize()) }} />)}
            </colgroup>
          )}
          <TableHeader className={preencherAltura ? "[&_th]:sticky [&_th]:top-0 [&_th]:z-20 [&_th]:bg-card" : undefined}>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {enableRowPinning && <TableHead className="w-10" />}
                {headerGroup.headers.map((header, indice) => {
                  const ajustavel = colunasAjustaveis && indice < headerGroup.headers.length - 1
                  return (
                    <TableHead key={header.id} className={colunasAjustaveis ? "relative" : undefined}
                      aria-label={ajustavel ? tituloColuna(header.column) : undefined}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                      {ajustavel && (
                        <div
                          role="separator"
                          aria-orientation="vertical"
                          aria-label={`Ajustar largura da coluna ${tituloColuna(header.column)}`}
                          title="Arraste para ajustar a largura. Clique duas vezes para restaurar."
                          tabIndex={0}
                          className="absolute -right-1.5 top-0 z-10 h-full w-3 cursor-col-resize touch-none select-none after:absolute after:inset-y-2 after:left-1/2 after:w-px after:-translate-x-1/2 after:bg-border hover:after:w-0.5 hover:after:bg-primary focus-visible:outline-none focus-visible:after:w-0.5 focus-visible:after:bg-primary"
                          onPointerDown={evento => iniciarArraste(evento, indice)}
                          onPointerMove={moverArraste}
                          onPointerUp={() => { arraste.current = null }}
                          onPointerCancel={() => { arraste.current = null }}
                          onKeyDown={evento => ajustarPeloTeclado(evento, indice)}
                          onDoubleClick={() => {
                            header.column.resetSize()
                            colunasVisiveis[indice + 1]?.resetSize()
                          }}
                        />
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              <>
                {table.getTopRows().map((row) => renderizarLinha(row, "topo"))}
                {table.getTopRows().length > 0 && (
                  <TableRow className="h-2 bg-transparent hover:bg-transparent">
                    <TableCell colSpan={totalColunas} className="p-0 border-b-2 border-border" />
                  </TableRow>
                )}
                {table.getCenterRows().map((row) => renderizarLinha(row, "centro"))}
                {table.getBottomRows().length > 0 && (
                  <TableRow className="h-2 bg-transparent hover:bg-transparent">
                    <TableCell colSpan={totalColunas} className="p-0 border-t-2 border-border" />
                  </TableRow>
                )}
                {table.getBottomRows().map((row) => renderizarLinha(row, "base"))}
              </>
            ) : (
              <TableRow>
                <TableCell
                  colSpan={totalColunas}
                  className="h-24 text-center text-muted-foreground"
                >
                  Nenhum resultado.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Paginação */}
      <DataTablePagination table={table} tamanhoPaginaFixo={tamanhoPaginaFixo !== undefined} />
    </div>
  )
}
