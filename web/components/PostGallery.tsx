import Image from 'next/image';

// Responsive image grid for a post's gallery. Only the first image gets
// priority (eager) loading, since it's the one most likely to be the page's
// Largest Contentful Paint — the rest lazy-load as normal.
export default function PostGallery({ images, alt }: { images: string[]; alt: string }) {
  if (images.length === 0) return null;

  return (
    <div className="post-gallery">
      {images.map((src, i) => (
        <div key={src} className="post-gallery-item">
          <Image
            src={src}
            alt={`${alt} — foto ${i + 1}`}
            fill
            sizes="(min-width: 672px) 33vw, 100vw"
            priority={i === 0}
          />
        </div>
      ))}
    </div>
  );
}
