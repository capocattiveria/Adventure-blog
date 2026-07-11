'use client';

import { useEffect, useRef, useState } from 'react';
import MagnifiedImage from '@/components/MagnifiedImage';

interface ImageLightboxProps {
  images: string[];
  index: number;
  alt: string;
  onClose: () => void;
  onNavigate: (index: number) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;

// Full-screen viewer opened by clicking a PostGallery thumbnail. Copy/download
// both fetch the image as a blob first rather than linking directly — a plain
// <a href download> is unreliable for cross-origin URLs (the backend serves
// images from a different origin than the frontend), and the Clipboard API
// needs actual image bytes, not a URL.
export default function ImageLightbox({ images, index, alt, onClose, onNavigate }: ImageLightboxProps) {
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  // opt-in: the hover lens is a nice extra, not everyone wants it fighting
  // with normal mouse movement over the image, so it starts off
  const [magnifyEnabled, setMagnifyEnabled] = useState(false);
  // The image's rendered size at 1x (i.e. under the normal max-width/
  // max-height + object-fit: contain CSS), read from the DOM once it loads.
  // Needed to zoom via real width/height in px — see the note by imageStyle
  // below for why that's necessary instead of transform: scale().
  const [baseSize, setBaseSize] = useState<{ width: number; height: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const url = images[index];

  // Each image starts back at 1x, not wherever the previous one was left,
  // and its predecessor's measured size shouldn't leak into its own zoom
  // math before its own onLoad fires. Adjusting state during render (rather
  // than in an effect) is React's recommended pattern for "reset on prop
  // change" — it resolves in the same render pass instead of causing an
  // extra one.
  const [prevIndex, setPrevIndex] = useState(index);
  if (index !== prevIndex) {
    setPrevIndex(index);
    setZoom(1);
    setBaseSize(null);
  }

  // Toggling the magnify lens remounts the <img> (plain <-> MagnifiedImage),
  // firing onLoad again. If we're currently zoomed, that new element's style
  // already carries the zoomed width/height, so re-measuring at that point
  // would read the *zoomed* size and corrupt baseSize. Only trust the first
  // measurement for a given image — it's always taken at 1x, before any
  // zoom-driven width/height override is applied.
  function handleImageLoad(img: HTMLImageElement) {
    if (baseSize === null) {
      setBaseSize({ width: img.clientWidth, height: img.clientHeight });
    }
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onNavigate((index - 1 + images.length) % images.length);
      if (e.key === 'ArrowRight') onNavigate((index + 1) % images.length);
      if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(MAX_ZOOM, z + ZOOM_STEP));
      if (e.key === '-') setZoom((z) => Math.max(MIN_ZOOM, z - ZOOM_STEP));
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [index, images.length, onClose, onNavigate]);

  // lock page scroll while the lightbox is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Re-centers the scroll position whenever the zoom level (or the image
  // itself) changes. This is what actually centers the zoomed-in view —
  // not CSS — since centering it via align-items/justify-content: center
  // (or margin: auto on the flex item, which was tried first) leaves one
  // side of the overflow unreachable by scrolling in most browsers. Direct
  // scrollLeft/scrollTop has no such caveat: nothing is stopping the user
  // from then scrolling anywhere, including all the way to an edge.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
  }, [zoom, index]);

  function handleZoomIn() {
    setZoom((z) => Math.min(MAX_ZOOM, +(z + ZOOM_STEP).toFixed(2)));
  }

  function handleZoomOut() {
    setZoom((z) => Math.max(MIN_ZOOM, +(z - ZOOM_STEP).toFixed(2)));
  }

  async function handleCopy() {
    setActionError(null);
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setActionError('Copy is not supported in this browser');
    }
  }

  async function handleDownload() {
    setActionError(null);
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = url.split('/').pop() || 'image.jpg';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      setActionError('Download failed');
    }
  }

  // Zooms via real width/height in pixels, not transform: scale(). A CSS
  // transform doesn't reliably grow the ancestor's scrollable overflow area
  // in every browser — the image visually overflows .lightbox-image-viewport
  // but the container never considers it scrollable, so part of it gets
  // clipped with no way to scroll to it. Actual box-model dimensions don't
  // have that ambiguity: growing width/height always extends scrollWidth/
  // scrollHeight correctly. At 1x we leave width/height alone entirely, so
  // the normal max-width/max-height + object-fit CSS still governs sizing.
  const imageStyle: React.CSSProperties =
    zoom > 1 && baseSize
      ? {
          width: baseSize.width * zoom,
          height: baseSize.height * zoom,
          maxWidth: 'none',
          maxHeight: 'none',
        }
      : {};

  return (
    <div className="lightbox-overlay" onClick={onClose}>
      <button type="button" className="lightbox-close" onClick={onClose} aria-label="Close">
        &times;
      </button>

      {images.length > 1 && (
        <button
          type="button"
          className="lightbox-nav lightbox-prev"
          onClick={(e) => {
            e.stopPropagation();
            onNavigate((index - 1 + images.length) % images.length);
          }}
          aria-label="Previous image"
        >
          &lsaquo;
        </button>
      )}

      {/* overflow: auto — once zoom scales the image past this box, the
          browser gives you scrollbars to pan around instead of it just
          spilling off-screen */}
      <div ref={viewportRef} className="lightbox-image-viewport" onClick={(e) => e.stopPropagation()}>
        {magnifyEnabled ? (
          <MagnifiedImage
            src={url}
            alt={alt}
            className="lightbox-image"
            style={imageStyle}
            onLoad={handleImageLoad}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- full-size original shown in a fixed overlay, not worth next/image here
          <img
            src={url}
            alt={alt}
            className="lightbox-image"
            style={imageStyle}
            onLoad={(e) => handleImageLoad(e.currentTarget)}
          />
        )}
      </div>

      {images.length > 1 && (
        <button
          type="button"
          className="lightbox-nav lightbox-next"
          onClick={(e) => {
            e.stopPropagation();
            onNavigate((index + 1) % images.length);
          }}
          aria-label="Next image"
        >
          &rsaquo;
        </button>
      )}

      <div className="lightbox-toolbar" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="lightbox-action"
          onClick={handleZoomOut}
          disabled={zoom <= MIN_ZOOM}
          aria-label="Zoom out"
        >
          &minus;
        </button>
        <span className="lightbox-zoom-level">{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          className="lightbox-action"
          onClick={handleZoomIn}
          disabled={zoom >= MAX_ZOOM}
          aria-label="Zoom in"
        >
          +
        </button>

        <label className="lightbox-toggle">
          <input
            type="checkbox"
            checked={magnifyEnabled}
            onChange={(e) => setMagnifyEnabled(e.target.checked)}
          />
          Magnify lens
        </label>

        <button type="button" className="lightbox-action" onClick={handleCopy}>
          {copied ? 'Copied!' : 'Copy'}
        </button>
        <button type="button" className="lightbox-action" onClick={handleDownload}>
          Download
        </button>
        {images.length > 1 && (
          <span className="lightbox-counter">
            {index + 1} / {images.length}
          </span>
        )}
      </div>

      {actionError && <p className="lightbox-error">{actionError}</p>}
    </div>
  );
}
