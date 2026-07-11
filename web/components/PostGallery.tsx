import Image from 'next/image';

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
