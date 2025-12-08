'use client';

interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  labels: string[];
}

export default function StepIndicator({ currentStep, totalSteps, labels }: StepIndicatorProps) {
  return (
    <div className="mb-8 space-y-4">
      {/* Progress Bar */}
      <div className="flex gap-3">
        {Array.from({ length: totalSteps }).map((_, idx) => (
          <div
            key={idx}
            className={`h-2 flex-1 rounded-full transition-all duration-300 border-2 border-border ${
              idx < currentStep
                ? 'bg-main'
                : idx === currentStep
                  ? 'bg-main/70'
                  : 'bg-secondary-background'
            }`}
          />
        ))}
      </div>

      {/* Step Labels */}
      <div className="flex justify-between items-center gap-4">
        {labels.map((label, idx) => (
          <div key={idx} className="flex-1 text-center">
            <div
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-border font-heading font-bold transition-all ${
                idx < currentStep
                  ? 'bg-main text-main-foreground'
                  : idx === currentStep
                    ? 'bg-main text-main-foreground shadow-[3px_3px_0px_0px_rgba(0,0,0,0.2)]'
                    : 'bg-secondary-background text-foreground/50'
              }`}
            >
              {idx + 1}
            </div>
            <p
              className={`mt-2 text-xs font-base transition-colors ${
                idx === currentStep
                  ? 'text-foreground font-heading'
                  : idx < currentStep
                    ? 'text-foreground/70'
                    : 'text-foreground/40'
              }`}
            >
              {label}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
