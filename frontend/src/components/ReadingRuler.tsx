import React, { useEffect, useState } from 'react';
import { useAccessibility } from '../contexts/AccessibilityContext';

export const ReadingRuler: React.FC = () => {
  const { readingRuler } = useAccessibility();
  const [topPos, setTopPos] = useState<number>(100);

  useEffect(() => {
    if (!readingRuler) return;

    const handleMouseMove = (e: MouseEvent) => {
      setTopPos(e.clientY);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [readingRuler]);

  if (!readingRuler) return null;

  return (
    <div
      className="reading-ruler-overlay"
      style={{ top: `${topPos}px` }}
      aria-hidden="true"
    />
  );
};
