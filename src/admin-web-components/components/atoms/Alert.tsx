import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '../../../ui-shared-utils'

const alertVariants = cva(
  'relative w-full rounded-lg border bg-card px-4 py-3 text-sm text-card-foreground [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-3.5 [&>svg]:text-foreground [&>svg~*]:pl-7',
  {
    variants: {
      variant: {
        default: '',
        // `[&_[data-slot=...]]:` styles the element inside that carries that mark: here the description, muted by default.
        destructive:
          'text-destructive [&>svg]:text-destructive [&_[data-slot=alert-description]]:text-destructive',
        // OpenCourier additions: soft ground, toned border and icon, the description in ink.
        success: 'bg-success-soft border-success/35 [&>svg]:text-success [&_[data-slot=alert-description]]:text-foreground',
        warning: 'bg-warning-soft border-warning-foreground/20 [&_[data-slot=alert-description]]:text-foreground',
        info: 'bg-info-soft border-info/30 [&>svg]:text-info [&_[data-slot=alert-description]]:text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, ...props }, ref) => (
  <div ref={ref} role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
))
Alert.displayName = 'Alert'

const AlertTitle = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h5 ref={ref} className={cn('mb-0.5 font-medium tracking-[-0.01em]', className)} {...props} />
  )
)
AlertTitle.displayName = 'AlertTitle'

const AlertDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="alert-description"
      className={cn('text-sm text-muted-foreground [&_p]:leading-relaxed', className)}
      {...props}
    />
  )
)
AlertDescription.displayName = 'AlertDescription'

export { Alert, AlertTitle, AlertDescription }
