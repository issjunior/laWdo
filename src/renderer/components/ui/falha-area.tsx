import type { ReactNode } from "react"
import { AlertCircle } from "lucide-react"

import { cn } from "@/lib/utils"

interface FalhaAreaProps {
  titulo?: string
  children: ReactNode
  /** Obrigatória: a falha ocupa a área toda e precisa oferecer uma saída. */
  acao: ReactNode
  className?: string
}

export function FalhaArea({ titulo, children, acao, className }: FalhaAreaProps) {
  return (
    <div role="alert" className={cn("flex flex-col items-center justify-center gap-3 p-6 text-center text-sm", className)}>
      <AlertCircle className="h-6 w-6 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
      <div className="space-y-1">
        {titulo && <p className="font-semibold">{titulo}</p>}
        <p>{children}</p>
      </div>
      {acao}
    </div>
  )
}
