'use client';

import { useEffect, useState } from 'react';

const CAROUSEL_IMAGES = [
  'https://images.unsplash.com/photo-1552664730-d307ca884978?w=600&h=600&fit=crop',
  'https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=600&h=600&fit=crop',
  'https://images.unsplash.com/photo-1552082692-5b0d2b7990f2?w=600&h=600&fit=crop',
];

export default function AuthCarousel() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setIsTransitioning(true);
      setCurrentSlide((prev) => (prev + 1) % CAROUSEL_IMAGES.length);
      setTimeout(() => setIsTransitioning(false), 500);
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-base border-4 border-border bg-secondary-background shadow-[8px_8px_0px_0px_rgba(0,0,0,0.3)]">
      {/* Carousel Images */}
      <div className="relative h-full w-full">
        {CAROUSEL_IMAGES.map((img, idx) => (
          <img
            key={idx}
            src={img}
            alt={`Carousel slide ${idx + 1}`}
            className={`absolute h-full w-full object-cover transition-opacity duration-500 ${
              idx === currentSlide ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ))}
      </div>

      {/* Overlay Gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/40" />

      {/* Slide Indicators */}
      <div className="absolute bottom-4 left-1/2 flex gap-2 -translate-x-1/2">
        {CAROUSEL_IMAGES.map((_, idx) => (
          <button
            key={idx}
            onClick={() => setCurrentSlide(idx)}
            className={`h-2 transition-all ${
              idx === currentSlide
                ? 'w-8 bg-main'
                : 'w-2 bg-white/50 hover:bg-white/75'
            } rounded-full border border-white`}
            aria-label={`Go to slide ${idx + 1}`}
          />
        ))}
      </div>

      {/* Branding Text */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <h2 className="text-4xl font-heading text-white drop-shadow-lg">Social Network</h2>
        <p className="mt-2 text-lg font-base text-white/80 drop-shadow">Connect. Share. Grow.</p>
      </div>
    </div>
  );
}
