import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '../../../ui-shared-utils';

const buttonVariants = cva(
  // Every button has a 1px edge, see through unless its variant colours it, so the focus edge moves nothing.
  'inline-flex items-center justify-center rounded-md border border-transparent text-sm font-medium transition active:scale-[.98] focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        // Its own edge colour: `input` is the darker field edge, which would make every outline button look like a field.
        outline:
          'border-border-strong bg-background text-foreground shadow-sm hover:bg-accent hover:text-accent-foreground',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
        blank: '',
        // OpenCourier additions: success moves a delivery forward; warning always takes ink text.
        success: 'bg-success text-success-foreground hover:bg-success/90',
        warning: 'bg-warning text-warning-foreground border-warning-foreground/15 hover:bg-warning/85',
      },
      size: {
        // A smallest height, not a fixed one: a long Greek label takes two lines on a phone, and the button grows with it.
        default: 'min-h-9 px-4 py-1.5',
        sm: 'min-h-8 px-3 py-1',
        lg: 'min-h-10 px-6 py-2',
        icon: 'h-9 w-9',
        // OpenCourier touch sizes: 48px for phones, 100px only for Accept and Decline on an offer.
        xl: "h-12 px-6 text-base font-semibold [&_svg:not([class*='size-'])]:size-5",
        offer: 'h-offer flex-1 rounded-xl px-6 text-base font-semibold',
        'icon-xl': 'size-12',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  isLoading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
  }
)
Button.displayName = 'Button'

export { Button, buttonVariants }
