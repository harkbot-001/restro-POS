"use client"

import { useState, useRef, useEffect, useCallback } from "react"

import { CoffeeIcon } from "lucide-react"

import {
  startLoginAction,
  verifyPinAction,
} from "@/actions/pin.actions"
import { verifyFirebaseAction } from "@/actions/auth.actions"
import { PhoneInput } from "@/components/phone-input"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useServerAction } from "@/hooks/use-server-action"
import { cn } from "@/lib/utils"
import { phoneSchema } from "@/lib/validators/shared"
import {
  initFirebaseClient,
  signInWithPhoneNumber,
  RecaptchaVerifier,
  getFirebaseAuth,
} from "@/lib/firebase-client"
import type { ConfirmationResult } from "firebase/auth"

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  OTP_USER_NOT_FOUND:
    "This phone number isn't registered. Ask your administrator to add you.",
  PIN_INVALID: "Incorrect PIN.",
  PIN_LOCKED: "Too many attempts. Use a one-time code to sign in.",
  FB_AUTH_ERROR: "Failed to verify with Firebase. Please try again.",
}

const toAuthMessage = (raw: string) => AUTH_ERROR_MESSAGES[raw] ?? raw

type Step = "phone" | "pin" | "code"

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const [step, setStep] = useState<Step>("phone")
  const [phone, setPhone] = useState("")
  const [pin, setPin] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [firebaseReady, setFirebaseReady] = useState(false)
  const [sendingSms, setSendingSms] = useState(false)

  // Firebase confirmation result (returned by signInWithPhoneNumber)
  const confirmationRef = useRef<ConfirmationResult | null>(null)
  // Hidden container for the invisible reCAPTCHA verifier.
  // Must stay in the DOM (not display:none) so MutationObserver can measure it.
  const recaptchaContainerRef = useRef<HTMLDivElement>(null)

  const start = useServerAction(startLoginAction, {
    onSuccess: (data) => {
      setError(null)
      setStep(data?.method === "pin" ? "pin" : "code")
    },
    onError: (message) => setError(toAuthMessage(message)),
  })

  const verifyPin = useServerAction(verifyPinAction, {
    redirectTo: "/dashboard",
    onError: (message) => {
      setError(toAuthMessage(message))
      if (message === "PIN_LOCKED") {
        // Steer to Firebase OTP flow
        handleSendFirebaseOtp()
      }
    },
  })

  const verifyFirebase = useServerAction(verifyFirebaseAction, {
    redirectTo: "/dashboard",
    onError: (message) => setError(toAuthMessage(message)),
  })

  // Initialize Firebase client on mount
  useEffect(() => {
    const init = async () => {
      try {
        initFirebaseClient()
        setFirebaseReady(true)
      } catch {
        // Firebase not configured — OTP step will show an error
        setFirebaseReady(false)
      }
    }
    init()
  }, [])

  const handlePhoneSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parsed = phoneSchema.safeParse(phone)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid phone number")
      return
    }
    setError(null)
    start.execute({ phone })
  }

  const handlePinSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!/^\d{4,6}$/.test(pin)) {
      setError("Enter your 4–6 digit PIN")
      return
    }
    setError(null)
    verifyPin.execute({ phone, pin })
  }

  /** Trigger Firebase to send the SMS OTP to the entered phone number. */
  const handleSendFirebaseOtp = useCallback(async () => {
    if (!firebaseReady) {
      setError("SMS login is not configured. Please contact your administrator.")
      return
    }
    setSendingSms(true)
    setError(null)
    try {
      const { auth } = initFirebaseClient()
      if (!recaptchaContainerRef.current) {
        throw new Error("reCAPTCHA container not mounted")
      }
      const appVerifier = new RecaptchaVerifier(
        auth,
        recaptchaContainerRef.current,
        { size: "invisible" }
      )
      const confirmation = await signInWithPhoneNumber(auth, phone, appVerifier)
      confirmationRef.current = confirmation
      setPin("")
      setCode("")
      setStep("code")
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : "Failed to send verification code."
      setError(msg)
    } finally {
      setSendingSms(false)
    }
  }, [phone, firebaseReady])

  const handleCodeSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code")
      return
    }
    setError(null)
    try {
      const confirmation = confirmationRef.current
      if (!confirmation) {
        setError("No verification session. Please request a new code.")
        return
      }
      await confirmation.confirm(code)
      const firebaseUser = getFirebaseAuth().currentUser
      if (!firebaseUser) {
        setError("No authenticated user. Please try again.")
        return
      }
      const idToken = await firebaseUser.getIdToken()
      verifyFirebase.execute({ idToken })
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message.includes("code") || error.message.includes("verification")
            ? "Incorrect verification code."
            : error.message
          : "Verification failed."
      setError(msg)
    }
  }

  const changeNumber = () => {
    setPin("")
    setCode("")
    setError(null)
    setStep("phone")
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      {/* Hidden container for Firebase reCAPTCHA verifier (invisible badge). */}
      <div ref={recaptchaContainerRef} className="absolute -top-[9999px] -left-[9999px] w-[1px] h-[1px] overflow-hidden" />
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="flex size-10 items-center justify-center rounded-md bg-primary/10 text-primary">
          <CoffeeIcon className="size-6" />
        </span>
        <h1 className="text-xl font-bold">Sign in to Vashnavi Cafe</h1>
        <FieldDescription>
          Manage Vashnavi Cafe&apos;s orders, inventory, and billing in one place.
        </FieldDescription>
      </div>

      {step === "phone" ? (
        <form onSubmit={handlePhoneSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="phone">Phone number</FieldLabel>
              <PhoneInput
                id="phone"
                onChange={(value) => {
                  setPhone(value)
                  if (error) {
                    setError(null)
                  }
                }}
                invalid={Boolean(error)}
                disabled={start.isPending}
              />
              <FieldDescription>
                Enter your PIN, or we&apos;ll text you a one-time code.
              </FieldDescription>
              {error ? (
                <FieldDescription className="text-destructive">
                  {error}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <Button type="submit" disabled={start.isPending}>
                {start.isPending ? "Please wait…" : "Continue"}
              </Button>
            </Field>
          </FieldGroup>
        </form>
      ) : null}

      {step === "pin" ? (
        <form onSubmit={handlePinSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="pin">PIN</FieldLabel>
              <Input
                id="pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                placeholder="••••••"
                value={pin}
                onChange={(event) => {
                  setPin(event.target.value.replace(/\D/g, "").slice(0, 6))
                  if (error) {
                    setError(null)
                  }
                }}
                aria-invalid={error ? true : undefined}
                autoFocus
              />
              <FieldDescription>
                Signing in as {phone}.{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={changeNumber}
                >
                  Change number
                </button>
              </FieldDescription>
              {error ? (
                <FieldDescription className="text-destructive">
                  {error}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <Button type="submit" disabled={verifyPin.isPending}>
                {verifyPin.isPending ? "Verifying…" : "Sign in"}
              </Button>
              <FieldDescription className="text-center">
                Forgot your PIN?{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={handleSendFirebaseOtp}
                  disabled={sendingSms}
                >
                  Sign in with a code instead
                </button>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </form>
      ) : null}

      {step === "code" ? (
        <form onSubmit={handleCodeSubmit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="code">Verification code</FieldLabel>
              <Input
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                  if (error) {
                    setError(null)
                  }
                }}
                aria-invalid={error ? true : undefined}
                autoFocus
              />
              <FieldDescription>
                Sent to {phone}.{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={changeNumber}
                >
                  Change number
                </button>
              </FieldDescription>
              {error ? (
                <FieldDescription className="text-destructive">
                  {error}
                </FieldDescription>
              ) : null}
            </Field>
            <Field>
              <Button type="submit" disabled={verifyFirebase.isPending || sendingSms}>
                {verifyFirebase.isPending ? "Verifying…" : "Verify & continue"}
              </Button>
              <FieldDescription className="text-center">
                Didn&apos;t get it?{" "}
                <button
                  type="button"
                  className="underline"
                  onClick={handleSendFirebaseOtp}
                  disabled={sendingSms || verifyFirebase.isPending}
                >
                  Resend code
                </button>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </form>
      ) : null}

      <FieldDescription className="px-6 text-center">
        By continuing, you agree to our <a href="#">Terms of Service</a> and{" "}
        <a href="#">Privacy Policy</a>.
      </FieldDescription>
    </div>
  )
}
