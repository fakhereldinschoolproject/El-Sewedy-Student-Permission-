import React from 'react';

/**
 * Official El Sewedy Electrometer & Ministry of Education Logos Lockup.
 * Preserves the exact official logos without distortion, cropping, or replacement.
 */
export default function BrandLogos({ onDarkSurface = false, compact = false }) {
  const containerBg = onDarkSurface
    ? 'bg-white/10 border-[#D9A441]/35'
    : 'bg-white border-[#061B3A]/12 shadow-sm';

  return (
    <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
      <div
        className={`flex items-center justify-center rounded-xl border ${containerBg} ${
          compact ? 'px-2 py-1 h-9' : 'px-2.5 py-1.5 h-10 sm:h-11'
        } transition-all`}
      >
        <img
          src={onDarkSurface ? '/logos/elsewedy-logo-white.png' : '/logos/elsewedy-logo.png'}
          alt="El Sewedy Electrometer"
          className={`${compact ? 'h-5 sm:h-6' : 'h-6 sm:h-7'} w-auto object-contain select-none`}
        />
      </div>

      <div
        className={`flex items-center justify-center rounded-xl border bg-white ${
          onDarkSurface ? 'border-[#D9A441]/45' : 'border-[#061B3A]/15 shadow-sm'
        } ${compact ? 'w-9 h-9 p-1' : 'w-10 h-10 sm:w-11 sm:h-11 p-1.5'} transition-all`}
      >
        <img
          src="/logos/ministry-education-logo.png"
          alt="Ministry of Education & Technical Education"
          className="w-full h-full object-contain select-none"
        />
      </div>
    </div>
  );
}
