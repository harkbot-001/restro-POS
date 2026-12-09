"use client"

import { useState, useRef, useEffect } from "react"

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

/** Human messages for the Firebase Auth error codes users actually hit. */
const FIREBASE_ERROR_MESSAGES: Record<string, string> = {
  "auth/invalid-phone-number": "That phone number isn't valid.",
  "auth/missing-phone-number": "Enter your phone number.",
  "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
  "auth/quota-exceeded": "SMS limit reached for today. Try again later or use your PIN.",
  "auth/invalid-verification-code": "Incorrect verification code.",
  "auth/code-expired": "This code has expired. Tap Resend code.",
  "auth/captcha-check-failed": "Security check failed. Please refresh and try again.",
  "auth/invalid-app-credential": "Security check failed. Please refresh and try again.",
  "auth/operation-not-allowed": "Phone sign-in isn't enabled for this app (Firebase console → Authentication → Sign-in method → Phone).",
  "auth/unauthorized-domain": "This domain isn't authorised in Firebase (Authentication → Settings → Authorized domains).",
  "auth/billing-not-enabled": "SMS sign-in needs billing enabled on the Firebase project.",
}

const toFirebaseMessage = (error: unknown, fallback: string): string => {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : ""
  if (code && FIREBASE_ERROR_MESSAGES[code]) {
    return FIREBASE_ERROR_MESSAGES[code]
  }
  if (code) {
    console.error("[firebase]", code, error)
  }
  return error instanceof Error ? error.message : fallback
}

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

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null)

  const resetRecaptcha = () => {
    recaptchaRef.current?.clear()
    recaptchaRef.current = null
  }

  // Clear the invisible reCAPTCHA widget when the form unmounts.
  useEffect(() => resetRecaptcha, [])

  /**
   * Ask Firebase to text the OTP. One RecaptchaVerifier is reused for every
   * send; creating a new one on the same element throws "reCAPTCHA has
   * already been rendered", which broke "Resend code".
   */
  const sendFirebaseOtp = async (targetPhone: string) => {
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
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(
          auth,
          recaptchaContainerRef.current,
          { size: "invisible" }
        )
      }
      const confirmation = await signInWithPhoneNumber(
        auth,
        targetPhone,
        recaptchaRef.current
      )
      confirmationRef.current = confirmation
      setPin("")
      setCode("")
      setStep("code")
    } catch (error: unknown) {
      // A failed attempt leaves the widget spent; start fresh next time.
      resetRecaptcha()
      setError(toFirebaseMessage(error, "Failed to send verification code."))
    } finally {
      setSendingSms(false)
    }
  }

  const handleSendFirebaseOtp = () => {
    void sendFirebaseOtp(phone)
  }

  const start = useServerAction(startLoginAction, {
    onSuccess: (data) => {
      setError(null)
      if (data?.method === "pin") {
        setStep("pin")
      } else {
        // No PIN (or PIN locked): text the code now. Previously this only
        // switched to the code step and never asked Firebase to send an SMS.
        void sendFirebaseOtp(phone)
      }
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
      const credential = await confirmation.confirm(code)
      const idToken = await credential.user.getIdToken()
      verifyFirebase.execute({ idToken })
    } catch (error: unknown) {
      setError(toFirebaseMessage(error, "Verification failed."))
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
