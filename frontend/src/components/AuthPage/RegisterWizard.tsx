'use client';

import { useState } from 'react';
import StepIndicator from './StepIndicator';
import RegisterStep1 from './RegisterStep1';
import RegisterStep2 from './RegisterStep2';
import RegisterStep3 from './RegisterStep3';
import { Button } from '@/components/ui/button';

interface RegisterWizardProps {
  isLoading: boolean;
  onSubmit: (formData: any) => Promise<void>;
  onSwitchToLogin: () => void;
}

export default function RegisterWizard({ isLoading, onSubmit, onSwitchToLogin }: RegisterWizardProps) {
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Form State
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    dateOfBirth: '',
    nickname: '',
    avatarUrl: '',
  });

  const [nicknameStatus, setNicknameStatus] = useState<'checking' | 'available' | 'taken' | null>(null);

  const updateField = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear error for this field
    setErrors((prev) => {
      const newErrors = { ...prev };
      delete newErrors[field];
      return newErrors;
    });
  };

  const validateStep = (currentStep: number): boolean => {
    const newErrors: Record<string, string> = {};

    if (currentStep === 1) {
      if (!formData.firstName.trim()) newErrors.firstName = 'First name is required';
      if (!formData.lastName.trim()) newErrors.lastName = 'Last name is required';
      if (!formData.email.trim()) newErrors.email = 'Email is required';
      if (!formData.email.includes('@')) newErrors.email = 'Invalid email format';
      if (formData.password.length < 6) newErrors.password = 'Password must be at least 6 characters';
      if (!formData.dateOfBirth) newErrors.dateOfBirth = 'Date of birth is required';
    }

    if (currentStep === 2) {
      if (nicknameStatus === 'taken') {
        newErrors.nickname = 'Nickname is already taken';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((prev) => Math.min(3, prev + 1));
    }
  };

  const handleBack = () => {
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleSubmit = async () => {
    if (validateStep(3)) {
      try {
        await onSubmit({
          ...formData,
          nickname: formData.nickname || undefined,
          avatar: formData.avatarUrl || undefined,
        });
      } catch (err) {
        console.error('Registration error:', err);
      }
    }
  };

  const STEPS = ['Account Info', 'Nickname', 'Avatar'];

  return (
    <div className="space-y-6">
      {/* Step Indicator */}
      <StepIndicator currentStep={step} totalSteps={3} labels={STEPS} />

      {/* Step Content with Fade Animation */}
      <div className="min-h-96 transition-all duration-300">
        {step === 1 && (
          <RegisterStep1
            formData={formData}
            errors={errors}
            updateField={updateField}
            disabled={isLoading}
          />
        )}
        {step === 2 && (
          <RegisterStep2
            formData={formData}
            errors={errors}
            updateField={updateField}
            nicknameStatus={nicknameStatus}
            setNicknameStatus={setNicknameStatus}
            disabled={isLoading}
          />
        )}
        {step === 3 && (
          <RegisterStep3
            formData={formData}
            updateField={updateField}
            disabled={isLoading}
          />
        )}
      </div>

      {/* Navigation Buttons */}
      <div className="flex gap-4 pt-6 border-t-2 border-border/30">
        <button
          type="button"
          onClick={handleBack}
          disabled={step === 1 || isLoading}
          className="flex-1 px-4 py-3 border-2 border-border rounded-base font-heading font-bold text-foreground hover:bg-secondary-background/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Back
        </button>

        {step < 3 ? (
          <button
            type="button"
            onClick={handleNext}
            disabled={isLoading}
            className="flex-1 px-4 py-3 bg-main text-main-foreground border-2 border-border rounded-base font-heading font-bold hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] disabled:opacity-50"
          >
            Next
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isLoading}
            className="flex-1 px-4 py-3 bg-main text-main-foreground border-2 border-border rounded-base font-heading font-bold hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] disabled:opacity-50"
          >
            {isLoading ? 'Creating Account...' : 'Create Account'}
          </button>
        )}
      </div>

      {/* Switch to Login */}
      <div className="flex items-center justify-center gap-2 pt-4 border-t-2 border-border/30">
        <p className="text-sm font-base text-foreground/70">Already have an account?</p>
        <button
          type="button"
          onClick={onSwitchToLogin}
          className="text-sm font-heading text-main hover:underline transition-colors"
        >
          Sign In
        </button>
      </div>
    </div>
  );
}
