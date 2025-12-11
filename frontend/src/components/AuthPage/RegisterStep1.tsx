'use client';

import { useState, useEffect, useRef } from 'react';
import { format } from 'date-fns';
import { Calendar as CalendarIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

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
  // Use ref to track if update is from user interaction to prevent infinite loops
  const isUserUpdate = useRef(false);
  const lastFormDataValue = useRef<string>(formData.dateOfBirth || '');

  // Date state for the date picker
  const [date, setDate] = useState<Date | undefined>(() => {
    if (formData.dateOfBirth) {
      const parsedDate = new Date(formData.dateOfBirth);
      return !isNaN(parsedDate.getTime()) ? parsedDate : undefined;
    }
    return undefined;
  });

  // Update formData when date changes (user selects a date)
  useEffect(() => {
    if (isUserUpdate.current && date) {
      // Format date as YYYY-MM-DD for backend
      const formattedDate = format(date, 'yyyy-MM-dd');
      if (formattedDate !== lastFormDataValue.current) {
        updateField('dateOfBirth', formattedDate);
        lastFormDataValue.current = formattedDate;
      }
      isUserUpdate.current = false;
    } else if (isUserUpdate.current && !date) {
      // User cleared the date
      if (lastFormDataValue.current !== '') {
        updateField('dateOfBirth', '');
        lastFormDataValue.current = '';
      }
      isUserUpdate.current = false;
    }
  }, [date, updateField]);

  // Sync date state when formData.dateOfBirth changes externally (only if not from user update)
  useEffect(() => {
    // Skip if this is a user-initiated update
    if (isUserUpdate.current) {
      return;
    }

    // Only update if formData actually changed
    if (formData.dateOfBirth !== lastFormDataValue.current) {
      if (formData.dateOfBirth) {
        const parsedDate = new Date(formData.dateOfBirth);
        if (!isNaN(parsedDate.getTime())) {
          const formattedDate = format(parsedDate, 'yyyy-MM-dd');
          if (formattedDate === formData.dateOfBirth) {
            setDate(parsedDate);
            lastFormDataValue.current = formData.dateOfBirth;
          }
        }
      } else {
        setDate(undefined);
        lastFormDataValue.current = '';
      }
    }
  }, [formData.dateOfBirth]);

  // Handler for date selection
  const handleDateSelect = (selectedDate: Date | undefined) => {
    isUserUpdate.current = true;
    setDate(selectedDate);
  };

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
            placeholder="John"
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
            placeholder="Doe"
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

      {/* Date of Birth */}
      <div className="space-y-2">
        <Label htmlFor="dateOfBirth" className="font-heading text-[var(--text)]">
          Date of Birth *
        </Label>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="noShadow"
              disabled={disabled}
              className={`w-full justify-start text-left font-base border-2 rounded-base bg-[var(--background)] px-3 py-2 text-[var(--text)] ${
                errors.dateOfBirth
                  ? 'border-red-500 focus:ring-red-500'
                  : 'border-[var(--border)] focus:ring-[var(--main)]'
              }`}
              aria-label="Date of birth"
              aria-describedby={errors.dateOfBirth ? 'dateOfBirth-error' : undefined}
            >
              <CalendarIcon className="mr-2 h-4 w-4" />
              {date ? format(date, 'PPP') : <span>Pick a date</span>}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto border-0! p-0">
            <Calendar
              mode="single"
              selected={date}
              onSelect={handleDateSelect}
              initialFocus
              disabled={disabled}
              captionLayout="dropdown"
              fromYear={1900}
              toYear={new Date().getFullYear()}
            />
          </PopoverContent>
        </Popover>
        {errors.dateOfBirth && (
          <p id="dateOfBirth-error" className="text-xs text-red-700 font-base font-bold mt-1">
            {errors.dateOfBirth}
          </p>
        )}
      </div>
    </div>
  );
}
