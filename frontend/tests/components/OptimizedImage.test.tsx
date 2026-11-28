
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  render,
  screen,
} from "@testing-library/react";

import OptimizedImage from "@/components/OptimizedImage";

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    sizes,
    fill,
    preload,
    className,
  }: {
    src: string;
    alt: string;
    sizes: string;
    fill?: boolean;
    preload?: boolean;
    className?: string;
  }) => (
    <img
      src={src}
      alt={alt}
      sizes={sizes}
      className={className}
      data-optimized="true"
      data-fill={String(fill)}
      data-preload={String(preload)}
    />
  ),
}));

const defaultProps = {
  alt: "Restaurant image",
  sizes: "100vw",
};

describe("OptimizedImage", () => {
  describe("Local and Cloudinary images", () => {
    it("should optimize local images", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="/images/restaurant.jpg"
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveAttribute(
        "data-optimized",
        "true",
      );
    });

    it("should optimize HTTPS Cloudinary images", () => {
      const src =
        "https://res.cloudinary.com/foodnest/image/upload/restaurant.webp";

      render(
        <OptimizedImage
          {...defaultProps}
          src={src}
        />,
      );

      const image = screen.getByRole("img");

      expect(image).toHaveAttribute(
        "data-optimized",
        "true",
      );

      expect(image).toHaveAttribute(
        "src",
        src,
      );
    });

    it("should enable fill mode", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="/restaurant.jpg"
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveAttribute("data-fill", "true");
    });

    it("should forward the sizes property", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="/restaurant.jpg"
          sizes="112px"
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveAttribute("sizes", "112px");
    });

    it("should forward custom CSS classes", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="/restaurant.jpg"
          className="object-cover rounded-lg"
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveClass(
        "object-cover",
        "rounded-lg",
      );
    });

    it("should disable preload by default", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="/restaurant.jpg"
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveAttribute(
        "data-preload",
        "false",
      );
    });

    it("should enable preload when requested", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="/restaurant.jpg"
          preload
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveAttribute(
        "data-preload",
        "true",
      );
    });
  });

  describe("External images", () => {
    it.each([
      "https://images.unsplash.com/photo-123",
      "https://example.com/food.jpg",
      "http://res.cloudinary.com/foodnest/image.jpg",
      "https://res.cloudinary.com.example.com/image.jpg",
      "//example.com/image.jpg",
      "relative-image.jpg",
      "invalid-url",
    ])(
      "should preserve unoptimized image source: %s",
      (src) => {
        render(
          <OptimizedImage
            {...defaultProps}
            src={src}
          />,
        );

        const image = screen.getByRole("img");

        expect(image).toHaveAttribute(
          "src",
          src,
        );

        expect(image).not.toHaveAttribute(
          "data-optimized",
        );
      },
    );

    it("should lazy-load external images by default", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="https://example.com/image.jpg"
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveAttribute("loading", "lazy");
    });

    it("should eagerly load preloaded external images", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="https://example.com/image.jpg"
          preload
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveAttribute("loading", "eager");
    });

    it("should use high fetch priority for preloaded images", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="https://example.com/image.jpg"
          preload
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveAttribute(
        "fetchpriority",
        "high",
      );
    });

    it("should use automatic fetch priority by default", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="https://example.com/image.jpg"
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveAttribute(
        "fetchpriority",
        "auto",
      );
    });

    it("should enable asynchronous decoding", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="https://example.com/image.jpg"
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveAttribute("decoding", "async");
    });

    it("should preserve custom external image classes", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src="https://example.com/image.jpg"
          className="object-cover"
        />,
      );

      expect(
        screen.getByRole("img"),
      ).toHaveClass(
        "absolute",
        "inset-0",
        "h-full",
        "w-full",
        "object-cover",
      );
    });
  });

  describe("Missing image fallback", () => {
    it.each([
      "",
      " ",
      "   ",
      "\t\n",
    ])(
      "should display a fallback for blank source: %j",
      (src) => {
        render(
          <OptimizedImage
            {...defaultProps}
            src={src}
          />,
        );

        expect(
          screen.getByText("Image unavailable"),
        ).toBeInTheDocument();

        expect(
          screen.getByRole("img", {
            name: defaultProps.alt,
          }),
        ).toBeInTheDocument();
      },
    );

    it("should not render an img element for missing sources", () => {
      const { container } = render(
        <OptimizedImage
          {...defaultProps}
          src=""
        />,
      );

      expect(
        container.querySelector("img"),
      ).toBeNull();
    });

    it("should preserve the accessible image label", () => {
      render(
        <OptimizedImage
          {...defaultProps}
          src=""
          alt="Paneer Tikka"
        />,
      );

      expect(
        screen.getByRole("img", {
          name: "Paneer Tikka",
        }),
      ).toBeInTheDocument();
    });
  });
});
