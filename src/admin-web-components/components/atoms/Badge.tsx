import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../../../ui-shared-utils';

const badgeVariants = cva(
  'inline-flex w-fit items-center rounded-full border border-transparent px-2 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        secondary: 'bg-secondary text-secondary-foreground',
        destructive: 'bg-destructive text-destructive-foreground',
        outline: 'border-border text-foreground',
        // OpenCourier additions: a soft ground with ink text, the tone carried by the border.
        success: 'bg-success-soft text-foreground border-success/30',
        warning: 'bg-warning-soft text-foreground border-warning-foreground/20',
        info: 'bg-info-soft text-info border-info/25',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
