import Image from "next/image";

interface OptimizedImageProps {
  src: string;
  alt: string;
  className?: string;
  sizes: string;
  preload?: boolean;
}

function isOptimizableImage(src: string): boolean {
  // Local images
  if (
    src.startsWith("/") &&
    !src.startsWith("//")
  ) {
    return true;
  }

  try {
    const url = new URL(src);

    return (
      url.protocol === "https:" &&
      url.hostname === "res.cloudinary.com"
    );
  } catch {
    return false;
  }
}

export default function OptimizedImage({
  src,
  alt,
  className = "",
  sizes,
  preload = false,
}: OptimizedImageProps) {
  // Missing image fallback
  if (!src?.trim()) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="absolute inset-0 flex items-center justify-center bg-gray-100 text-sm text-gray-500"
      >
        Image unavailable
      </div>
    );
  }

  // Preserve existing external image URLs
  // without using the Next.js image optimizer.
  if (!isOptimizableImage(src)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        loading={preload ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={preload ? "high" : "auto"}
        className={`absolute inset-0 h-full w-full ${className}`}
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      preload={preload}
      className={className}
    />
  );
}
