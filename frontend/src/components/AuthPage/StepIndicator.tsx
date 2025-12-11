'use client';

interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
}

export default function StepIndicator({ currentStep, totalSteps }: StepIndicatorProps) {
  return (
    <div className="mb-6">
      {/* Progress Bar Only */}
      <div className="flex gap-2">
        {Array.from({ length: totalSteps }).map((_, idx) => (
          <div
            key={idx}
            className={`h-3 flex-1 rounded-base transition-all duration-300 border-2 border-[var(--border)] ${
              idx < currentStep
                ? 'bg-[var(--main)]'
                : idx === currentStep
                  ? 'bg-[var(--main)]/70'
                  : 'bg-[var(--secondary-background)]'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
