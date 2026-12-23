import { cn } from '../../../ui-shared-utils'

/**
 * The co-op's sign. One component for every place that shows it, so the picture's address stands once. Give `label` where
 * no words stand beside it. Without one a screen reader skips it.
 */
export function OpenCourierSign({ label = '', className }: { label?: string; className?: string }) {
  return (
    <img src="/opencourier-sign.png" alt={label} width={42} height={48} className={cn('w-auto shrink-0', className)} />
  )
}
