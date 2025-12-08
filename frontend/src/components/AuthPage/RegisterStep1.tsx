'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface RegisterStep1Props {
  formData: any;
  errors: Record<string, string>;
  updateField: (field: string, value: any) => void;
  disabled: boolean;
}

export default function RegisterStep1({
  formData,
  errors,
  updateField,
  disabled,
}: RegisterStep1Props) {
  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-heading text-foreground">Create Your Account</h2>
      <p className="text-sm text-foreground/70 font-base">Enter your basic information</p>

      <div className="grid grid-cols-2 gap-4">
        {/* First Name */}
        <div className="space-y-2">
          <Label htmlFor="firstName" className="font-heading text-foreground">
            First Name *
          </Label>
          <Input
            id="firstName"
            type="text"
            placeholder="John"
            value={formData.firstName}
            onChange={(e) => updateField('firstName', e.target.value)}
            disabled={disabled}
            className={`border-2 rounded-base bg-background px-3 py-2 font-base focus:outline-none focus:ring-2 ${
              errors.firstName ? 'border-red-500 focus:ring-red-500' : 'border-border focus:ring-main'
            }`}
            aria-label="First name"
            aria-describedby={errors.firstName ? 'firstName-error' : undefined}
          />
          {errors.firstName && (
            <p id="firstName-error" className="text-xs text-red-600 font-base">
              {errors.firstName}
            </p>
          )}
        </div>

        {/* Last Name */}
        <div className="space-y-2">
          <Label htmlFor="lastName" className="font-heading text-foreground">
            Last Name *
          </Label>
          <Input
            id="lastName"
            type="text"
            placeholder="Doe"
            value={formData.lastName}
            onChange={(e) => updateField('lastName', e.target.value)}
            disabled={disabled}
            className={`border-2 rounded-base bg-background px-3 py-2 font-base focus:outline-none focus:ring-2 ${
              errors.lastName ? 'border-red-500 focus:ring-red-500' : 'border-border focus:ring-main'
            }`}
            aria-label="Last name"
            aria-describedby={errors.lastName ? 'lastName-error' : undefined}
          />
          {errors.lastName && (
            <p id="lastName-error" className="text-xs text-red-600 font-base">
              {errors.lastName}
            </p>
          )}
        </div>
      </div>

      {/* Email */}
      <div className="space-y-2">
        <Label htmlFor="email" className="font-heading text-foreground">
          Email Address *
        </Label>
        <Input
          id="email"
          type="email"
          placeholder="you@example.com"
          value={formData.email}
          onChange={(e) => updateField('email', e.target.value)}
          disabled={disabled}
          className={`border-2 rounded-base bg-background px-3 py-2 font-base focus:outline-none focus:ring-2 ${
            errors.email ? 'border-red-500 focus:ring-red-500' : 'border-border focus:ring-main'
          }`}
          aria-label="Email address"
          aria-describedby={errors.email ? 'email-error' : undefined}
        />
        {errors.email && (
          <p id="email-error" className="text-xs text-red-600 font-base">
            {errors.email}
          </p>
        )}
      </div>

      {/* Password */}
      <div className="space-y-2">
        <Label htmlFor="password" className="font-heading text-foreground">
          Password * <span className="text-xs text-foreground/60">(min. 6 chars)</span>
        </Label>
        <Input
          id="password"
          type="password"
          placeholder="••••••••"
          value={formData.password}
          onChange={(e) => updateField('password', e.target.value)}
          disabled={disabled}
          className={`border-2 rounded-base bg-background px-3 py-2 font-base focus:outline-none focus:ring-2 ${
            errors.password ? 'border-red-500 focus:ring-red-500' : 'border-border focus:ring-main'
          }`}
          aria-label="Password"
          aria-describedby={errors.password ? 'password-error' : undefined}
        />
        {errors.password && (
          <p id="password-error" className="text-xs text-red-600 font-base">
            {errors.password}
          </p>
        )}
      </div>

      {/* Date of Birth */}
      <div className="space-y-2">
        <Label htmlFor="dateOfBirth" className="font-heading text-foreground">
          Date of Birth *
        </Label>
        <Input
          id="dateOfBirth"
          type="date"
          value={formData.dateOfBirth}
          onChange={(e) => updateField('dateOfBirth', e.target.value)}
          disabled={disabled}
          className={`border-2 rounded-base bg-background px-3 py-2 font-base focus:outline-none focus:ring-2 ${
            errors.dateOfBirth ? 'border-red-500 focus:ring-red-500' : 'border-border focus:ring-main'
          }`}
          aria-label="Date of birth"
          aria-describedby={errors.dateOfBirth ? 'dateOfBirth-error' : undefined}
        />
        {errors.dateOfBirth && (
          <p id="dateOfBirth-error" className="text-xs text-red-600 font-base">
            {errors.dateOfBirth}
          </p>
        )}
      </div>
    </div>
  );
}
