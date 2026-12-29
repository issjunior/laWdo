import { useEffect, useState, type ReactNode } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

export const LIMITE_ANDAMENTO_MS = 15_000

interface AlertaAndamentoProps {
  titulo?: string
  children: ReactNode
  aoTentarNovamente: () => void
}

/** Espera que nunca fica sem saída: após o limite, avisa e oferece nova tentativa. */
export function AlertaAndamento({ titulo, children, aoTentarNovamente }: AlertaAndamentoProps) {
  const [tentativa, setTentativa] = useState(0)
  const [demorando, setDemorando] = useState(false)

  useEffect(() => {
    const temporizador = setTimeout(() => setDemorando(true), LIMITE_ANDAMENTO_MS)
    return () => clearTimeout(temporizador)
  }, [tentativa])

  if (!demorando) return (
    <Alert variant="andamento">
      {titulo && <AlertTitle>{titulo}</AlertTitle>}
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )

  return (
    <Alert variant="atencao" role="status">
      {titulo && <AlertTitle>{titulo}</AlertTitle>}
      <AlertDescription className="flex flex-wrap items-center gap-3">
        <span>{!titulo && <>{children} </>}Está demorando mais que o esperado. Tente novamente ou continue usando o laWdo.</span>
        <Button type="button" variant="outline" size="sm" onClick={() => {
          setDemorando(false)
          setTentativa(atual => atual + 1)
          aoTentarNovamente()
        }}>Tentar novamente</Button>
      </AlertDescription>
    </Alert>
  )
}
