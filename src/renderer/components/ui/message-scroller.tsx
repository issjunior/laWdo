/**
 * Histórico de conversa com posição preservada. Adaptado da variante `new-york-v4` do registro
 * shadcn, que não publica o item no estilo `new-york` deste projeto.
 */
import * as React from 'react';
import { MessageScroller as Primitivo } from '@shadcn/react/message-scroller';
import { ArrowDown } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const MessageScrollerProvider = Primitivo.Provider;

function MessageScroller({ className, ...props }: React.ComponentProps<typeof Primitivo.Root>) {
  return <Primitivo.Root className={cn('relative flex size-full min-h-0 flex-col overflow-hidden', className)} {...props} />;
}

function MessageScrollerViewport({ className, ...props }: React.ComponentProps<typeof Primitivo.Viewport>) {
  return (
    <Primitivo.Viewport
      className={cn('size-full min-h-0 min-w-0 overflow-y-auto overscroll-contain data-pending-scroll:invisible', className)}
      {...props}
    />
  );
}

function MessageScrollerContent({ className, ...props }: React.ComponentProps<typeof Primitivo.Content>) {
  return <Primitivo.Content className={cn('flex h-max min-h-full flex-col gap-4', className)} {...props} />;
}

function MessageScrollerItem({ className, ...props }: React.ComponentProps<typeof Primitivo.Item>) {
  return <Primitivo.Item className={cn('min-w-0 shrink-0', className)} {...props} />;
}

function MessageScrollerButton({ className, ...props }: React.ComponentProps<typeof Primitivo.Button>) {
  return (
    <Primitivo.Button
      className={cn(
        'absolute bottom-2 left-1/2 -translate-x-1/2 gap-1 shadow-md data-[active=false]:pointer-events-none data-[active=false]:invisible',
        className,
      )}
      render={<Button type="button" variant="outline" size="sm" />}
      {...props}
    >
      <ArrowDown aria-hidden="true" />
      Ir à última mensagem
    </Primitivo.Button>
  );
}

export {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
};
