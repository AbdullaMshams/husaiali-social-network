"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function Step3Avatar({
  avatarUrl,
  setAvatarUrl,
  firstName,
  lastName,
}: {
  avatarUrl: string;
  setAvatarUrl: (v: string) => void;
  firstName: string;
  lastName: string;
}) {
  const [preview, setPreview] = useState<string>(avatarUrl || "");
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Generate initials SVG and upload if user skips a file
  async function generateInitialsAndUpload() {
    const initials = [firstName, lastName]
      .filter(Boolean)
      .map((n) => n[0]?.toUpperCase() || "")
      .join("") || "AA";

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
        <rect width="100%" height="100%" fill="#111827"/>
        <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
          font-family="system-ui, -apple-system, Segoe UI" font-size="96" fill="#F3F4F6">${initials}</text>
      </svg>
    `;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const file = new File([blob], "avatar.svg", { type: "image/svg+xml" });

    const form = new FormData();
    form.append("avatar", file);

    const res = await fetch("http://localhost:8082/api/uploads/avatar", {
      method: "POST",
      body: form,
      credentials: "include",
    });

    if (!res.ok) {
      throw new Error("Failed to upload initials avatar");
    }
    const data = await res.json();
    setAvatarUrl(data.url); // store returned URL in wizard state
    setPreview(data.url);
  }

  // Handle file selection and upload to backend
  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const form = new FormData();
    form.append("avatar", file);

    const res = await fetch("http://localhost:8082/api/uploads/avatar", {
      method: "POST",
      body: form,
      credentials: "include",
    });

    if (!res.ok) {
      // Basic error; add UI if desired
      return;
    }
    const data = await res.json();
    setAvatarUrl(data.url);
    setPreview(data.url);
  }

  // Sync preview with existing avatarUrl if provided
  useEffect(() => {
    if (avatarUrl) setPreview(avatarUrl);
  }, [avatarUrl]);

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">Add an avatar (optional)</h2>

      {/* Preview */}
      <div className="flex items-center gap-4">
        <div className="h-24 w-24 overflow-hidden rounded-full border border-neutral-200 bg-neutral-100">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Avatar preview" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-neutral-400">No image</div>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="avatarFile">Upload file</Label>
          <Input
            id="avatarFile"
            type="file"
            accept="image/*"
            ref={fileRef}
            onChange={handleFileSelected}
          />
          <p className="text-xs text-neutral-500">Max ~5MB. JPEG/PNG/WebP recommended.</p>
        </div>
      </div>

      {/* Fallback generator */}
      <div className="flex items-center gap-3">
        <Button variant="default" onClick={generateInitialsAndUpload}>
          Use initials
        </Button>
        <p className="text-xs text-neutral-500">If you skip upload, we’ll generate an initials avatar.</p>
      </div>
    </div>
  );
}
