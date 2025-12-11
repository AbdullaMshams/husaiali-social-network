'use client';

import { useState } from 'react';
import Squares from '@/components/Squares';
import LandingAuthForm from './LandingAuthForm';
import Image from 'next/image';

export default function LandingPage() {
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');

  const handleGetStartedClick = () => {
    setAuthMode('register');
    setShowAuth(true);
  };

  return (
    <div className="min-h-screen bg-[var(--background)] relative overflow-hidden">
      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 min-h-screen">
        {/* Left Side - Content & Form */}
        <div className="relative z-10 flex flex-col justify-center items-center p-8 md:p-12 lg:p-16">
          {!showAuth ? (
            /* Landing Content */
            <div className="space-y-8 max-w-lg text-center">
              {/* Title and Description */}
              <div className="space-y-6">
                <h1 className="text-5xl md:text-6xl lg:text-7xl font-heading text-[var(--text)] leading-tight">
                  Stay <span className="text-[var(--main)]">COOL!</span> With Social Chat
                </h1>
                <p className="text-lg md:text-xl font-base text-[var(--text)]/70 leading-relaxed">
                  Anyone willing to get acquainted and communicate can install it for free and use without limits.
                </p>
              </div>

              {/* Get Started Button */}
              <button
                onClick={handleGetStartedClick}
                className="px-8 py-4 bg-[var(--text)] text-[var(--background)] border-4 border-[var(--border)] rounded-base font-heading font-bold text-lg hover:translate-x-1 hover:translate-y-1 transition-transform shadow-[4px_4px_0px_0px_rgba(0,0,0,0.3)] hover:shadow-none"
              >
                Get Started
              </button>
            </div>
          ) : (
            /* Auth Form - No Background Box */
            <div className="w-full max-w-md">
              <LandingAuthForm initialMode={authMode} />
            </div>
          )}
        </div>

        {/* Right Side - Squares Background + Image */}
        <div className="relative hidden lg:block">
          {/* Squares Background */}
          <div className="absolute inset-0 w-full h-full">
            <Squares direction="diagonal" speed={0.2} squareSize={50} />
          </div>
          
          {/* PNG Image with Transparent Background */}
          <div className="relative z-10 w-full h-full flex items-center justify-center p-8">
            <div className="relative w-full max-w-md aspect-square">
              {/* Placeholder for the uploaded PNG - replace with actual image path */}
              <img
                src="/images/Hand-holding-phone.png"
                alt="Social Chat Illustration"
                className="w-full h-full object-contain"
                onError={(e) => {
                  // Fallback if image doesn't exist - show a placeholder
                  const target = e.target as HTMLImageElement;
                  target.style.display = 'none';
                  // if (!target.nextElementSibling) {
                  //   const placeholder = document.createElement('div');
                  //   placeholder.className = 'w-full h-full bg-[var(--main)]/20 border-4 border-[var(--border)] rounded-base flex items-center justify-center';
                  //   // placeholder.innerHTML = '<p class="text-[var(--text)]/50 font-base">Illustration Image</p>';
                  //   target.parentElement?.appendChild(placeholder);
                  // }
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
