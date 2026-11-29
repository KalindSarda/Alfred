import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useState } from "react";
import { api, describeError } from "../api";
import { Orb } from "../components/Orb";
import { inviteEmailFromHash } from "../invite";
import { clearInviteHash } from "../inviteUrl";
import { Button, ErrorText, Field, inputClass } from "../components/ui";
import type { Me } from "../api";

function rememberedEmail(): string {
  try {
    return localStorage.getItem("fin:email") ?? "";
  } catch {
    return "";
  }
}

export function Login() {
  const client = useQueryClient();
  // An invitation link opens the sign-in screen with the invited address already filled in.
  const [email, setEmail] = useState(() => inviteEmailFromHash(window.location.hash) ?? rememberedEmail());
  useEffect(() => clearInviteHash(), []);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [viaEmail, setViaEmail] = useState(false);

  const request = useMutation({
    mutationFn: () =>
      api.post("/api/auth/request-code", { email: email.trim(), ...(viaEmail && { channel: "email" }) }),
    onSuccess: () => {
      try {
        localStorage.setItem("fin:email", email.trim());
      } catch {
        // remembering the email is a convenience only
      }
      setCode("");
      setStep("code");
    },
  });

  const verify = useMutation({
    mutationFn: () => api.post<{ user: Me }>("/api/auth/verify-code", { email: email.trim(), code }),
    onSuccess: ({ user }) => client.setQueryData(["me"], user),
  });

  const submitEmail = (event: FormEvent) => {
    event.preventDefault();
    request.mutate();
  };
  const submitCode = (event: FormEvent) => {
    event.preventDefault();
    verify.mutate();
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <header className="text-center">
        <Orb size={56} className="mx-auto mb-4 block" />
        <h1 className="text-4xl">Alfred</h1>
        <p className="mt-1 text-sm text-soft">Your personal ledger. Sign in with a one-time code.</p>
      </header>

      {step === "email" ? (
        <form onSubmit={submitEmail} className="space-y-4">
          <Field label="Email">
            <input
              className={inputClass}
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-brand"
              checked={viaEmail}
              onChange={(e) => setViaEmail(e.target.checked)}
            />
            Send the code to my email instead of Telegram
          </label>
          <ErrorText>{request.isError ? describeError(request.error) : ""}</ErrorText>
          <Button type="submit" className="w-full" disabled={request.isPending}>
            {request.isPending ? "Sending…" : "Send code"}
          </Button>
        </form>
      ) : (
        <form onSubmit={submitCode} className="space-y-4">
          <p className="text-sm text-soft">
            If <strong>{email}</strong> is registered, a 6-digit code is on its way. It works once and expires in 5
            minutes.
          </p>
          <Field label="6-digit code">
            <input
              className={`${inputClass} text-center text-2xl tracking-[0.4em]`}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </Field>
          <ErrorText>{verify.isError ? describeError(verify.error) : ""}</ErrorText>
          <Button type="submit" className="w-full" disabled={verify.isPending || code.length !== 6}>
            {verify.isPending ? "Checking…" : "Sign in"}
          </Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => setStep("email")}>
            Use a different email or resend
          </Button>
        </form>
      )}
    </main>
  );
}
