'use client';

import { useState } from 'react';
import Image from 'next/image';
import ImageLightbox from '@/components/ImageLightbox';

// Responsive image grid for a post's gallery, rendered at the bottom of the
// post (see PostBody) — so nothing here is a Largest Contentful Paint
// candidate, and every thumbnail lazy-loads normally. Clicking any
// thumbnail opens ImageLightbox for a full-size, navigable view.
export default function PostGallery({ images, alt }: { images: string[]; alt: string }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (images.length === 0) return null;

  return (
    <>
      <div className="post-gallery">
        {images.map((src, i) => (
          <button
            type="button"
            key={src}
            className="post-gallery-item"
            onClick={() => setOpenIndex(i)}
            aria-label={`Open image ${i + 1} of ${images.length}`}
          >
            <Image
              src={src}
              alt={`${alt} — foto ${i + 1}`}
              fill
              sizes="(min-width: 672px) 33vw, 100vw"
            />
          </button>
        ))}
      </div>

      {openIndex !== null && (
        <ImageLightbox
          images={images}
          index={openIndex}
          alt={alt}
          onClose={() => setOpenIndex(null)}
          onNavigate={setOpenIndex}
        />
      )}
    </>
  );
}
