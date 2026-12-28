import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { AlertCircle, CheckCircle, TriangleAlert } from "lucide-react"

import { cn } from "@/lib/utils"

// O "!" vence as cores de `.dark p` em globals.css.
const mensagemCurtaVariants = cva("flex items-start gap-1.5 text-xs", {
  variants: {
    variant: {
      destructive: "text-red-700 dark:text-red-400!",
      atencao: "text-amber-700 dark:text-amber-400!",
      sucesso: "text-green-700 dark:text-green-400!",
    },
  },
  defaultVariants: { variant: "destructive" },
})

const icones = { destructive: AlertCircle, atencao: TriangleAlert, sucesso: CheckCircle }

/** Mensagem de uma linha junto ao campo ou item a que se refere; as demais usam `Alert`. */
const MensagemCurta = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement> & VariantProps<typeof mensagemCurtaVariants>
>(({ className, variant, children, ...props }, ref) => {
  const Icone = icones[variant ?? "destructive"]
  return (
    <p ref={ref} className={cn(mensagemCurtaVariants({ variant }), className)} {...props}>
      <Icone className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </p>
  )
})
MensagemCurta.displayName = "MensagemCurta"

export { MensagemCurta }
