'use client';

import { useState, useEffect } from 'react';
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
  // Parse existing dateOfBirth if available
  const getDateParts = () => {
    if (formData.dateOfBirth) {
      const date = new Date(formData.dateOfBirth);
      if (!isNaN(date.getTime())) {
        return {
          day: date.getDate().toString(),
          month: (date.getMonth() + 1).toString(), // JavaScript months are 0-indexed
          year: date.getFullYear().toString(),
        };
      }
    }
    return { day: '', month: '', year: '' };
  };

  const initialDateParts = getDateParts();
  const [day, setDay] = useState<string>(initialDateParts.day);
  const [month, setMonth] = useState<string>(initialDateParts.month);
  const [year, setYear] = useState<string>(initialDateParts.year);

  // Sync state when formData.dateOfBirth changes externally
  useEffect(() => {
    const parts = getDateParts();
    if (parts.day !== day || parts.month !== month || parts.year !== year) {
      setDay(parts.day);
      setMonth(parts.month);
      setYear(parts.year);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.dateOfBirth]);

  // Update formData when any date part changes
  useEffect(() => {
    if (day && month && year) {
      const dayNum = parseInt(day);
      const monthNum = parseInt(month);
      const yearNum = parseInt(year);

      // Validate date
      const date = new Date(yearNum, monthNum - 1, dayNum);
      if (
        date.getFullYear() === yearNum &&
        date.getMonth() === monthNum - 1 &&
        date.getDate() === dayNum
      ) {
        // Format as YYYY-MM-DD
        const formattedDate = `${yearNum}-${monthNum.toString().padStart(2, '0')}-${dayNum.toString().padStart(2, '0')}`;
        updateField('dateOfBirth', formattedDate);
      }
    } else {
      updateField('dateOfBirth', '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, month, year]);

  // Generate arrays for dropdowns
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const months = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' },
  ];
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 120 }, (_, i) => currentYear - i); // Last 120 years

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-heading text-[var(--text)]">Create Your Account</h2>
      <p className="text-sm text-[var(--text)]/70 font-base">Enter your basic information</p>

      <div className="grid grid-cols-2 gap-4">
        {/* First Name */}
        <div className="space-y-2">
          <Label htmlFor="firstName" className="font-heading text-[var(--text)]">
            First Name *
          </Label>
          <Input
            id="firstName"
            type="text"
            placeholder="Ahmed"
            value={formData.firstName}
            onChange={(e) => updateField('firstName', e.target.value)}
            disabled={disabled}
            className={`border-2 rounded-base bg-[var(--background)] px-3 py-2 font-base focus:outline-none focus:ring-2 ${
              errors.firstName ? 'border-red-500 focus:ring-red-500' : 'border-[var(--border)] focus:ring-[var(--main)]'
            }`}
            aria-label="First name"
            aria-describedby={errors.firstName ? 'firstName-error' : undefined}
          />
          {errors.firstName && (
            <p id="firstName-error" className="text-xs text-red-700 font-base font-bold mt-1">
              {errors.firstName}
            </p>
          )}
        </div>

        {/* Last Name */}
        <div className="space-y-2">
          <Label htmlFor="lastName" className="font-heading text-[var(--text)]">
            Last Name *
          </Label>
          <Input
            id="lastName"
            type="text"
            placeholder="Jallad"
            value={formData.lastName}
            onChange={(e) => updateField('lastName', e.target.value)}
            disabled={disabled}
            className={`border-2 rounded-base bg-[var(--background)] px-3 py-2 font-base focus:outline-none focus:ring-2 ${
              errors.lastName ? 'border-red-500 focus:ring-red-500' : 'border-[var(--border)] focus:ring-[var(--main)]'
            }`}
            aria-label="Last name"
            aria-describedby={errors.lastName ? 'lastName-error' : undefined}
          />
          {errors.lastName && (
            <p id="lastName-error" className="text-xs text-red-700 font-base font-bold mt-1">
              {errors.lastName}
            </p>
          )}
        </div>
      </div>

      {/* Email */}
      <div className="space-y-2">
        <Label htmlFor="email" className="font-heading text-[var(--text)]">
          Email Address *
        </Label>
        <Input
          id="email"
          type="email"
          placeholder="you@example.com"
          value={formData.email}
          onChange={(e) => updateField('email', e.target.value)}
          disabled={disabled}
          className={`border-2 rounded-base bg-[var(--background)] px-3 py-2 font-base focus:outline-none focus:ring-2 ${
            errors.email ? 'border-red-500 focus:ring-red-500' : 'border-[var(--border)] focus:ring-[var(--main)]'
          }`}
          aria-label="Email address"
          aria-describedby={errors.email ? 'email-error' : undefined}
        />
        {errors.email && (
          <p id="email-error" className="text-xs text-red-700 font-base font-bold mt-1">
            {errors.email}
          </p>
        )}
      </div>

      {/* Password */}
      <div className="space-y-2">
        <Label htmlFor="password" className="font-heading text-[var(--text)]">
          Password * <span className="text-xs text-[var(--text)]/60">(min. 8 chars, uppercase, lowercase, number)</span>
        </Label>
        <Input
          id="password"
          type="password"
          placeholder="••••••••"
          value={formData.password}
          onChange={(e) => updateField('password', e.target.value)}
          disabled={disabled}
          className={`border-2 rounded-base bg-[var(--background)] px-3 py-2 font-base focus:outline-none focus:ring-2 ${
            errors.password ? 'border-red-500 focus:ring-red-500' : 'border-[var(--border)] focus:ring-[var(--main)]'
          }`}
          aria-label="Password"
          aria-describedby={errors.password ? 'password-error' : undefined}
        />
        {errors.password && (
          <p id="password-error" className="text-xs text-red-700 font-base font-bold mt-1">
            {errors.password}
          </p>
        )}
      </div>

      {/* Date of Birth - 3 Dropdowns */}
      <div className="space-y-2">
        <Label className="font-heading text-[var(--text)]">
          Date of Birth *
        </Label>
        <div className="grid grid-cols-3 gap-3">
          {/* Day Dropdown */}
          <div className="space-y-1">
            <select
              id="day"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              disabled={disabled}
              className={`w-full border-2 rounded-base bg-[var(--background)] px-3 py-2 font-base text-[var(--text)] focus:outline-none focus:ring-2 ${
                errors.dateOfBirth
                  ? 'border-red-500 focus:ring-red-500'
                  : 'border-[var(--border)] focus:ring-[var(--main)]'
              }`}
            >
              <option value="">Day</option>
              {days.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Month Dropdown */}
          <div className="space-y-1">
            <select
              id="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              disabled={disabled}
              className={`w-full border-2 rounded-base bg-[var(--background)] px-3 py-2 font-base text-[var(--text)] focus:outline-none focus:ring-2 ${
                errors.dateOfBirth
                  ? 'border-red-500 focus:ring-red-500'
                  : 'border-[var(--border)] focus:ring-[var(--main)]'
              }`}
            >
              <option value="">Month</option>
              {months.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Year Dropdown */}
          <div className="space-y-1">
            <select
              id="year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              disabled={disabled}
              className={`w-full border-2 rounded-base bg-[var(--background)] px-3 py-2 font-base text-[var(--text)] focus:outline-none focus:ring-2 ${
                errors.dateOfBirth
                  ? 'border-red-500 focus:ring-red-500'
                  : 'border-[var(--border)] focus:ring-[var(--main)]'
              }`}
            >
              <option value="">Year</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>
        {errors.dateOfBirth && (
          <p id="dateOfBirth-error" className="text-xs text-red-700 font-base font-bold mt-1">
            {errors.dateOfBirth}
          </p>
        )}
      </div>
    </div>
  );
}
