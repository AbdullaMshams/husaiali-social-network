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
  onSwitchToLogin?: () => void;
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
      if (!formData.firstName.trim()) {
        newErrors.firstName = 'Please enter your first name';
      } else if (formData.firstName.trim().length < 2) {
        newErrors.firstName = 'First name must be at least 2 characters';
      }
      
      if (!formData.lastName.trim()) {
        newErrors.lastName = 'Please enter your last name';
      } else if (formData.lastName.trim().length < 2) {
        newErrors.lastName = 'Last name must be at least 2 characters';
      }
      
      if (!formData.email.trim()) {
        newErrors.email = 'Please enter your email address';
      } else if (!formData.email.includes('@')) {
        newErrors.email = 'Please enter a valid email address (e.g., name@example.com)';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        newErrors.email = 'Email format is invalid. Please check and try again';
      }
      
      if (!formData.password) {
        newErrors.password = 'Please create a password';
      } else if (formData.password.length < 8) {
        newErrors.password = 'Password must be at least 8 characters long';
      } else if (/\s/.test(formData.password)) {
        newErrors.password = 'Password must not contain spaces';
      } else if (!/[A-Z]/.test(formData.password)) {
        newErrors.password = 'Password must contain at least one uppercase letter';
      } else if (!/[a-z]/.test(formData.password)) {
        newErrors.password = 'Password must contain at least one lowercase letter';
      } else if (!/[0-9]/.test(formData.password)) {
        newErrors.password = 'Password must contain at least one number';
      } else if (formData.password.length > 128) {
        newErrors.password = 'Password is too long (maximum 128 characters)';
      }
      
      if (!formData.dateOfBirth) {
        newErrors.dateOfBirth = 'Please select your date of birth';
      } else {
        const birthDate = new Date(formData.dateOfBirth);
        const today = new Date();
        const age = today.getFullYear() - birthDate.getFullYear();
        const monthDiff = today.getMonth() - birthDate.getMonth();
        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
          const actualAge = age - 1;
          if (actualAge < 13) {
            newErrors.dateOfBirth = 'You must be at least 13 years old to register';
          } else if (actualAge > 120) {
            newErrors.dateOfBirth = 'Please enter a valid date of birth';
          }
        } else if (age < 13) {
          newErrors.dateOfBirth = 'You must be at least 13 years old to register';
        } else if (age > 120) {
          newErrors.dateOfBirth = 'Please enter a valid date of birth';
        }
      }
    }

    if (currentStep === 2) {
      if (formData.nickname && formData.nickname.trim().length > 0) {
        if (formData.nickname.trim().length < 3) {
          newErrors.nickname = 'Nickname must be at least 3 characters';
        } else if (formData.nickname.trim().length > 30) {
          newErrors.nickname = 'Nickname must be less than 30 characters';
        } else if (!/^[a-zA-Z0-9._-]+$/.test(formData.nickname.trim())) {
          newErrors.nickname = 'Nickname can only contain letters, numbers, dots, dashes, and underscores';
        } else if (nicknameStatus === 'taken') {
          newErrors.nickname = 'This nickname is already taken. Please choose another one';
        } else if (nicknameStatus === 'checking') {
          newErrors.nickname = 'Please wait while we check availability';
        }
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = async () => {
    // First validate locally
    if (!validateStep(step)) {
      // Scroll to first error if validation fails
      const firstErrorField = Object.keys(errors)[0];
      if (firstErrorField) {
        const element = document.getElementById(firstErrorField);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          element.focus();
        }
      }
      return;
    }

    // Backend validation for step 1 (email check)
    if (step === 1) {
      try {
        const res = await fetch(
          `http://localhost:8082/api/users/check-email?email=${encodeURIComponent(formData.email)}`,
          { method: 'GET', credentials: 'include' }
        );
        
        if (res.ok) {
          const data = await res.json();
          if (!data.available) {
            setErrors({ email: 'This email is already registered. Please use a different email or log in.' });
            const emailElement = document.getElementById('email');
            if (emailElement) {
              emailElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
              emailElement.focus();
            }
            return;
          }
        } else {
          // If check fails, still allow proceeding (backend will catch it on final submit)
          console.error('Email check failed:', res.status);
        }
      } catch (err) {
        console.error('Error checking email:', err);
        // If check fails, still allow proceeding (backend will catch it on final submit)
      }
    }

    // Backend validation for step 2 (nickname check if provided)
    if (step === 2 && formData.nickname && formData.nickname.trim().length > 0) {
      // Wait for nickname status to be determined
      if (nicknameStatus === 'checking') {
        setErrors({ nickname: 'Please wait while we check availability' });
        return;
      }
      
      if (nicknameStatus === 'taken') {
        setErrors({ nickname: 'This nickname is already taken. Please choose another one' });
        const nicknameElement = document.getElementById('nickname');
        if (nicknameElement) {
          nicknameElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
          nicknameElement.focus();
        }
        return;
      }

      // If nickname is provided but status is null, check it now
      if (nicknameStatus === null) {
        try {
          setNicknameStatus('checking');
          const res = await fetch(
            `http://localhost:8082/api/users/check-nickname?nickname=${encodeURIComponent(formData.nickname.trim())}`,
            { method: 'GET', credentials: 'include' }
          );
          
          if (res.ok) {
            const data = await res.json();
            if (!data.available) {
              setNicknameStatus('taken');
              setErrors({ nickname: 'This nickname is already taken. Please choose another one' });
              const nicknameElement = document.getElementById('nickname');
              if (nicknameElement) {
                nicknameElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                nicknameElement.focus();
              }
              return;
            } else {
              setNicknameStatus('available');
            }
          }
        } catch (err) {
          console.error('Error checking nickname:', err);
          setNicknameStatus(null);
        }
      }
    }

    // If validation passes, move to next step
    setStep((prev) => Math.min(3, prev + 1));
  };

  const handleBack = () => {
    setStep((prev) => Math.max(1, prev - 1));
  };

  const generateDefaultNickname = async (firstName: string, lastName: string): Promise<string> => {
    const baseNickname = `${firstName.toLowerCase()}.${lastName.toLowerCase()}`.replace(/\s+/g, '');
    let nickname = baseNickname;
    let counter = 1;

    while (true) {
      try {
        const res = await fetch(
          `http://localhost:8082/api/users/check-nickname?nickname=${encodeURIComponent(nickname)}`,
          { method: 'GET', credentials: 'include' }
        );
        const data = await res.json();
        if (data.available) {
          return nickname;
        }
        // Nickname is taken, try with number
        nickname = `${baseNickname}${counter}`;
        counter++;
        // Safety limit
        if (counter > 999) {
          return `${baseNickname}${Date.now()}`;
        }
      } catch (err) {
        console.error('Error checking nickname:', err);
        // If check fails, just use the base nickname
        return baseNickname;
      }
    }
  };

  const handleSubmit = async () => {
    if (!validateStep(3)) {
      return;
    }

    try {
      // Generate default nickname if not provided
      let finalNickname = formData.nickname?.trim();
      if (!finalNickname || finalNickname === '') {
        finalNickname = await generateDefaultNickname(formData.firstName, formData.lastName);
      }

      await onSubmit({
        ...formData,
        nickname: finalNickname, // Always send a nickname (never undefined)
        avatar: formData.avatarUrl || undefined,
      });
    } catch (err) {
      console.error('Registration error:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Step Indicator */}
      <StepIndicator currentStep={step} totalSteps={3} />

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
      <div className="flex gap-4 pt-6 border-t-4 border-[var(--border)]/30">
        <button
          type="button"
          onClick={handleBack}
          disabled={step === 1 || isLoading}
          className="flex-1 px-4 py-3 border-2 border-[var(--border)] rounded-base font-heading font-bold text-[var(--text)] hover:bg-[var(--secondary-background)]/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Back
        </button>

        {step < 3 ? (
          <button
            type="button"
            onClick={handleNext}
            disabled={isLoading}
            className="flex-1 px-4 py-3 bg-[var(--main)] text-[var(--background)] border-2 border-[var(--border)] rounded-base font-heading font-bold hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] disabled:opacity-50"
          >
            Next
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isLoading}
            className="flex-1 px-4 py-3 bg-[var(--main)] text-[var(--background)] border-2 border-[var(--border)] rounded-base font-heading font-bold hover:translate-x-0.5 hover:translate-y-0.5 transition-transform shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] disabled:opacity-50"
          >
            {isLoading ? 'Creating Account...' : 'Create Account'}
          </button>
        )}
      </div>
    </div>
  );
}
