import { useState } from 'react';
import { Gamepad2, Glasses, Projector, Speaker, Wrench } from 'lucide-react';
import type { EquipmentCategory } from '../types/rental';

interface EquipmentImageProps {
  src: string;
  alt: string;
  category: EquipmentCategory;
  className?: string;
}

const PS5_DUALSENSE_IMAGE = '/src/assets/images/gear_ps5_console_1797238003751.jpg';
const LEGACY_PS5_IMAGES = new Set([
  '/src/assets/images/gear_ps5_console_1796202676492.jpg',
  '/src/assets/images/gear_ps5_console_1797237872932.jpg',
]);

export function EquipmentImage({ src, alt, category, className = '' }: EquipmentImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolvedSrc = LEGACY_PS5_IMAGES.has(src) ? PS5_DUALSENSE_IMAGE : src;
  const failed = failedSrc === resolvedSrc;

  if (!resolvedSrc || failed) {
    const Icon =
      category === 'PS5'
        ? Gamepad2
        : category === 'VR'
          ? Glasses
          : category === 'Projector'
            ? Projector
            : category === 'Speaker'
              ? Speaker
              : Wrench;
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 select-none ${className}`}
        aria-label={alt}
      >
        <Icon className="w-7 h-7 stroke-[1.6]" />
        <span className="mt-1.5 text-xs font-medium text-slate-600">{category}</span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(resolvedSrc)}
      className={`object-cover bg-slate-100 ${className}`}
    />
  );
}
