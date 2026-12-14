
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export default function HeroSection() {
  return (
    <section className="relative flex min-h-[400px] flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-orange-50 via-white to-orange-100 px-6 py-16 text-center">

      {/* Decorative background */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-orange-200/40 blur-3xl" />

      <div className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-orange-200/40 blur-3xl" />

      {/* Hero heading */}
      <h1 className="relative animate-fade-up text-4xl font-extrabold tracking-tight text-gray-900 md:text-6xl">
        Delicious Food,
        <span className="gradient-text"> Delivered Fast!</span>
      </h1>

      {/* Hero description */}
      <p className="relative mt-5 max-w-xl animate-fade-up animation-delay-100 text-base leading-relaxed text-gray-600 md:text-lg">
        Discover delicious meals from your favorite restaurants.
        Fresh food delivered to your doorstep.
      </p>

      {/* Explore button */}
      <Link
        href="/restaurants"
        className="group relative mt-7 inline-flex w-fit animate-fade-up animation-delay-200 items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white transition-all duration-300 hover:-translate-y-1 hover:bg-orange-600 hover:shadow-lg hover:shadow-orange-500/30 active:translate-y-0"
      >
        Explore Restaurants

        <ArrowRight
          size={16}
          className="transition-transform duration-300 group-hover:translate-x-1"
        />
      </Link>
    </section>
  );
}
