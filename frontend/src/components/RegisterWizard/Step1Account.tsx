"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Step1Account({
  firstName,
  setFirstName,
  lastName,
  setLastName,
  email,
  setEmail,
  password,
  setPassword,
  dateOfBirth,
  setDateOfBirth,
}: {
  firstName: string;
  setFirstName: (v: string) => void;
  lastName: string;
  setLastName: (v: string) => void;
  email: string;
  setEmail: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  dateOfBirth: string;
  setDateOfBirth: (v: string) => void;
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">Account information</h2>

      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="firstName">First name</Label>
          <Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="lastName">Last name</Label>
          <Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <p className="text-xs text-neutral-500">Use at least 8 characters; include a number or symbol.</p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="dob">Date of birth</Label>
        <Input id="dob" type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} required />
      </div>
    </div>
  );
}
