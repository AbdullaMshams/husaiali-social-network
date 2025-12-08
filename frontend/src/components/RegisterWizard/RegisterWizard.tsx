"use client";

import { useState } from "react";
import Step1Account from "./Step1Account";
import Step2Nickname from "./Step2Nickname";
import Step3Avatar from "./Step3Avatar";
import { registerUser } from "@/lib/api/auth";
import { Button } from "@/components/ui/button";

export default function RegisterWizard() {
  // Track wizard step (1..3)
  const [step, setStep] = useState(1);

  // Centralized form state for all steps
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [nicknameAvailable, setNicknameAvailable] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [nickname, setNickname] = useState("");
  const [avatarUrl, setAvatarUrl] = useState(""); // URL returned by upload endpoint

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Navigation helpers
  const next = () => setStep((s) => Math.min(3, s + 1));
  const back = () => setStep((s) => Math.max(1, s - 1));

  // Final submit: assemble payload and call backend register
  async function handleCreateAccount() {
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      await registerUser({
  firstName,
  lastName,
  email,
  password,
  dateOfBirth,
  nickname: nickname || undefined,
  avatar: avatarUrl || undefined, // must match backend field name
});
      setSuccess("Account created successfully. You can log in now.");
    } catch (e: any) {
      setError(e?.message || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-2xl rounded-xl border border-neutral-200 bg-white p-6 shadow-lg">
      {/* Step indicator */}
      <div className="mb-6 flex items-center gap-2">
        <div className={`h-2 flex-1 rounded ${step >= 1 ? "bg-black" : "bg-neutral-200"}`} />
        <div className={`h-2 flex-1 rounded ${step >= 2 ? "bg-black" : "bg-neutral-200"}`} />
        <div className={`h-2 flex-1 rounded ${step >= 3 ? "bg-black" : "bg-neutral-200"}`} />
      </div>

      {/* Step content */}
      {step === 1 && (
        <Step1Account
          firstName={firstName}
          setFirstName={setFirstName}
          lastName={lastName}
          setLastName={setLastName}
          email={email}
          setEmail={setEmail}
          password={password}
          setPassword={setPassword}
          dateOfBirth={dateOfBirth}
          setDateOfBirth={setDateOfBirth}
        />
      )}
      {step === 2 && (
        <Step2Nickname
 nickname={nickname}
  setNickname={setNickname}
  firstName={firstName}
  lastName={lastName}
  available={nicknameAvailable}
  setAvailable={setNicknameAvailable}
/>
      )}
      {step === 3 && (
        <Step3Avatar avatarUrl={avatarUrl} setAvatarUrl={setAvatarUrl} firstName={firstName} lastName={lastName} />
      )}

      {/* Errors / success */}
      {error && <p className="mt-4 text-sm font-medium text-red-600">{error}</p>}
      {success && <p className="mt-4 text-sm font-medium text-green-600">{success}</p>}

      {/* Controls */}
      <div className="mt-6 flex items-center justify-between">
        <Button variant="default" onClick={back} disabled={step === 1}>
          Back
        </Button>
        {step < 3 ? (
  <Button
    onClick={next}
    disabled={step === 2 && nicknameAvailable === false} // block if nickname taken
  >
    Next
  </Button>
) : (
  <Button onClick={handleCreateAccount} disabled={submitting}>
    {submitting ? "Creating…" : "Create account"}
  </Button>
)}
      </div>
    </div>
  );
}
