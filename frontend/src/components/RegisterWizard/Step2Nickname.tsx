"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkNickname } from "@/lib/api/auth";

export default function Step2Nickname({
 nickname,
  setNickname,
  firstName,
  lastName,
  available,
  setAvailable,
}: {
  nickname: string;
  setNickname: (v: string) => void;
  firstName: string;
  lastName: string;
  available: boolean | null;
  setAvailable: (v: boolean | null) => void;
}) {
//   const [available, setAvailable] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);

  // Suggest a default placeholder based on first+last name
  const suggested = [firstName, lastName].filter(Boolean).join("").toLowerCase();

  useEffect(() => {
    // Do not check empty nickname
    if (!nickname) {
    setAvailable(null); // update parent
    return;
  }

  const t = setTimeout(async () => {
    try {
      const ok = await checkNickname(nickname);
      setAvailable(ok); // update parent
    } catch {
      setAvailable(null);
    }
  }, 400);

  return () => clearTimeout(t);
}, [nickname, setAvailable]);

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">Choose a nickname (optional)</h2>

      <div className="grid gap-2">
        <Label htmlFor="nickname">Nickname</Label>
        <Input
          id="nickname"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder={suggested || "yournickname"}
        />
        {checking && <p>Checking…</p>}
{available === true && <p>Nickname is available ✅</p>}
{available === false && <p>Nickname is taken ❌</p>}

        <p className="text-xs text-neutral-500">
          Leave blank to let the system generate a default nickname during registration.
        </p>
      </div>
    </div>
  );
}
