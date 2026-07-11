'use client';

import { useRef, useState } from 'react';

interface MagnifiedImageProps {
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  onLoad?: (img: HTMLImageElement) => void;
}

const LENS_SIZE = 180; // px, diameter of the round zoom lens
const ZOOM = 2.5;

// Classic "magnifying glass" hover effect: a circular lens follows the
// cursor showing a zoomed-in crop of the same image via a scaled
// background-image, positioned to match whatever's under the cursor. Needs
// a real <img> (not next/image) so the lens math can read its actual
// rendered size via getBoundingClientRect. Mouse-only by design — touch
// devices simply never see the lens, same as most product-zoom UIs.
export default function MagnifiedImage({ src, alt, className, style, onLoad }: MagnifiedImageProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [lens, setLens] = useState<{ x: number; y: number; bgW: number; bgH: number; bgX: number; bgY: number } | null>(
    null,
  );

  function handleMouseMove(e: React.MouseEvent<HTMLImageElement>) {
    const rect = imgRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
      setLens(null);
      return;
    }

    setLens({
      x,
      y,
      bgW: rect.width * ZOOM,
      bgH: rect.height * ZOOM,
      bgX: x * ZOOM - LENS_SIZE / 2,
      bgY: y * ZOOM - LENS_SIZE / 2,
    });
  }

  return (
    <div className="magnify-wrap">
      {/* eslint-disable-next-line @next/next/no-img-element -- needs a real <img> for pixel-accurate lens math against its rendered size */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        className={className}
        style={style}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setLens(null)}
        onClick={(e) => e.stopPropagation()}
        onLoad={(e) => onLoad?.(e.currentTarget)}
      />
      {lens && (
        <div
          className="magnify-lens"
          style={{
            left: lens.x - LENS_SIZE / 2,
            top: lens.y - LENS_SIZE / 2,
            width: LENS_SIZE,
            height: LENS_SIZE,
            backgroundImage: `url(${src})`,
            backgroundSize: `${lens.bgW}px ${lens.bgH}px`,
            backgroundPosition: `-${lens.bgX}px -${lens.bgY}px`,
          }}
        />
      )}
    </div>
  );
}
