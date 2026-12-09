import * as React from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface CampoSegredoProps extends Omit<React.ComponentProps<'input'>, 'type' | 'value'> {
  value: string;
  /** Há um segredo guardado que será mantido se o campo ficar em branco. */
  salva: boolean;
  /** Falso quando o sistema não oferece criptografia local. */
  protegida: boolean;
  nome?: 'senha' | 'chave';
  icone?: React.ReactNode;
}

export const CampoSegredo = React.forwardRef<HTMLInputElement, CampoSegredoProps>(
  ({ value, salva, protegida, nome = 'senha', icone, className, placeholder, disabled, 'aria-describedby': descricao, ...props }, ref) => {
    const [visivel, setVisivel] = React.useState(false);
    const idAjuda = React.useId();
    const preenchido = value.length > 0;
    const rotuloVisibilidade = `${visivel ? 'Ocultar' : 'Mostrar'} ${nome}`;

    React.useEffect(() => {
      if (!preenchido) setVisivel(false);
    }, [preenchido]);

    return (
      <div className="space-y-2">
        <div className="relative">
          {icone}
          <Input
            {...props}
            ref={ref}
            value={value}
            disabled={disabled}
            type={visivel ? 'text' : 'password'}
            autoComplete="new-password"
            aria-describedby={cn(descricao, salva && idAjuda) || undefined}
            placeholder={salva ? '••••••••••••' : placeholder}
            className={cn('pr-10', salva && 'placeholder:text-foreground', className)}
          />
          <Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2 text-muted-foreground" disabled={disabled || !preenchido} aria-label={rotuloVisibilidade} title={rotuloVisibilidade} aria-pressed={visivel} onClick={() => setVisivel(atual => !atual)}>
            {visivel ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
        </div>
        {salva && (
          <p id={idAjuda} className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="secondary" className="gap-1">
              <ShieldCheck className="h-3 w-3 text-primary" aria-hidden="true" />Salva
            </Badge>
            <span>
              {preenchido
                ? `Ao salvar, a ${nome} digitada substituirá a guardada.`
                : `Preenchida e ${protegida ? 'guardada com segurança' : 'salva'} neste computador. Deixe em branco para manter ou digite para substituir.`}
            </span>
          </p>
        )}
      </div>
    );
  },
);
CampoSegredo.displayName = 'CampoSegredo';
