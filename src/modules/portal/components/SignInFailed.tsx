import { CloudSlash, XCircle } from '@phosphor-icons/react'
import { Alert, AlertDescription, AlertTitle } from '../../../admin-web-components'

interface SignInFailedProps {
  title: string
  text: string
  // True when the server gave no answer: nobody refused anything, so the box is yellow and not red.
  noAnswer: boolean
}

/** Why a sign in or a password reset did not go through (spec 0096, AC-27). */
export function SignInFailed({ title, text, noAnswer }: SignInFailedProps) {
  return (
    <Alert variant={noAnswer ? 'warning' : 'destructive'}>
      {noAnswer ? <CloudSlash className="size-5" /> : <XCircle className="size-5" />}
      <AlertTitle className="text-base">{title}</AlertTitle>
      <AlertDescription className="break-words text-base">{text}</AlertDescription>
    </Alert>
  )
}
