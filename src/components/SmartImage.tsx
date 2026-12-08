import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SmartImage: React.FC<SmartImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1C1C22] via-[#25252D] to-[#3A1C22] text-white/80 p-3 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <MapPin className="w-6 h-6 text-[#FF4D5A] mb-1.5 shrink-0" />
        <span className="text-[11px] font-medium leading-tight line-clamp-2">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
