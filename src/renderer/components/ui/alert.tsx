import * as React from "react"
import { AlertCircle, CheckCircle, Loader2, TriangleAlert, type LucideIcon } from "lucide-react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const alertVariants = cva(
  "relative w-full rounded-lg border p-4 [&>svg~*]:pl-7 [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 [&>svg]:text-foreground",
  {
    variants: {
      variant: {
        default: "bg-background text-foreground",
        destructive:
          "border-red-400/50 bg-red-50 text-foreground dark:bg-red-950/30 [&>svg]:text-red-600 dark:[&>svg]:text-red-400",
        atencao:
          "border-amber-400/50 bg-amber-50 text-foreground dark:bg-amber-950/30 [&>svg]:text-amber-600 dark:[&>svg]:text-amber-400",
        sucesso:
          "border-green-400/50 bg-green-50 text-foreground dark:bg-green-950/30 [&>svg]:text-green-700 dark:[&>svg]:text-green-400",
        andamento:
          "border-primary/30 bg-primary/5 text-foreground [&>svg]:animate-spin [&>svg]:text-primary",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const iconesVariante: Partial<Record<NonNullable<VariantProps<typeof alertVariants>["variant"]>, LucideIcon>> = {
  destructive: AlertCircle,
  atencao: TriangleAlert,
  sucesso: CheckCircle,
  andamento: Loader2,
}

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, children, ...props }, ref) => {
  const Icone = variant ? iconesVariante[variant] : undefined
  return (
    <div
      ref={ref}
      role={variant === "sucesso" || variant === "andamento" ? "status" : "alert"}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      {Icone && <Icone className="h-4 w-4" aria-hidden="true" />}
      {children}
    </div>
  )
})
Alert.displayName = "Alert"

const AlertTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn("mb-1 font-medium leading-none tracking-tight", className)}
    {...props}
  />
))
AlertTitle.displayName = "AlertTitle"

const AlertDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("text-sm [&_p]:leading-relaxed", className)}
    {...props}
  />
))
AlertDescription.displayName = "AlertDescription"

export { Alert, AlertTitle, AlertDescription }
