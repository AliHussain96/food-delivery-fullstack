"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

import AuthNav from "./AuthNav";
import LocationSelector from "./LocationSelector";
import NotificationBell from "./notifications/NotificationBell";

const navLinks = [
  { name: "Home", href: "/", icon: "⌂" },
  { name: "Restaurants", href: "/restaurants", icon: "🍽️" },
  { name: "Favorites", href: "/favorites", icon: "♥" },
  { name: "Cart", href: "/cart", icon: "🛒" },
  { name: "Orders", href: "/orders", icon: "📦" },
];

function NavigationLinks({
  pathname,
  mobile = false,
  onNavigate,
}: {
  pathname: string | null;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const isActive = (href: string) => {
    if (href === "/") {
      return pathname === "/";
    }

    return (
      pathname === href ||
      pathname?.startsWith(`${href}/`)
    );
  };

  return (
    <>
      {navLinks.map((link) => {
        const active = isActive(link.href);

        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={`group relative flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-all duration-200 ${
              active
                ? "bg-orange-50 text-orange-600"
                : "text-gray-600 hover:bg-orange-50 hover:text-orange-600"
            } ${mobile ? "w-full py-3" : ""}`}
          >
            <span className="text-lg transition-transform duration-200 group-hover:scale-110">
              {link.icon}
            </span>

            <span>{link.name}</span>

            {!mobile && (
              <span
                className={`absolute bottom-0 left-3 right-3 h-0.5 rounded-full bg-orange-500 transition-transform duration-200 ${
                  active
                    ? "scale-x-100"
                    : "scale-x-0 group-hover:scale-x-100"
                }`}
              />
            )}
          </Link>
        );
      })}
    </>
  );
}

// Navigation links with active pathname
function PathnameNavigation({
  mobile = false,
  onNavigate,
}: {
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <NavigationLinks
      pathname={pathname}
      mobile={mobile}
      onNavigate={onNavigate}
    />
  );
}

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] =
    useState(false);

  const { user } = useAuth();

  // Identify restaurant owner
  const isOwner =
    user?.role === "restaurant_owner";

  // Identify delivery partner
  const isDeliveryPartner =
    user?.role === "delivery_partner";

  return (
    <header className="sticky top-0 z-50 border-b border-orange-100 bg-white/95 shadow-sm backdrop-blur-md">

      <nav className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-3 sm:px-5 lg:px-6">

        {/* FoodNest Logo */}
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex shrink-0 items-center gap-2"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-lg text-white shadow-sm sm:h-10 sm:w-10">
            🍴
          </span>

          <span className="text-xl font-extrabold tracking-tight text-orange-600 sm:text-2xl">
            Food
            <span className="text-gray-900">
              Nest
            </span>
          </span>
        </Link>

        {/* Desktop Navigation Links */}
        <div className="hidden items-center gap-0 xl:flex">

          <Suspense
            fallback={
              <NavigationLinks pathname={null} />
            }
          >
            <PathnameNavigation />
          </Suspense>

          {/* Desktop Owner Dashboard */}
          {isOwner && (
            <Link
              href="/owner/dashboard"
              className="ml-3 inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-orange-600 hover:shadow-md"
            >
              <span className="text-lg">📊</span>
              <span>Dashboard</span>
            </Link>
          )}

          {/* Desktop Delivery Partner Dashboard */}
          {isDeliveryPartner && (
            <Link
              href="/delivery/dashboard"
              className="ml-3 inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-orange-600 hover:shadow-md"
            >
              <span className="text-lg">🛵</span>
              <span>Delivery Dashboard</span>
            </Link>
          )}

        </div>

        {/* Location, Authentication and Menu */}
        {/* Location, Authentication and Menu */}
<div className="flex shrink-0 items-center gap-1.5">

  {/* Deliver To Button */}
  <LocationSelector />

  {/* Real-time Notification Bell */}
  {user && <NotificationBell />}

  {/* Desktop Authentication and Admin Dashboard */}
  <div className="hidden shrink-0 xl:block">
    <AuthNav />
  </div>

          {/* Mobile and Tablet Menu Button */}
          <button
            type="button"
            onClick={() =>
              setMobileMenuOpen((previous) => !previous)
            }
            aria-label={
              mobileMenuOpen
                ? "Close navigation menu"
                : "Open navigation menu"
            }
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-100 bg-orange-50 text-orange-600 transition hover:bg-orange-100 xl:hidden"
          >
            <span className="text-xl">
              {mobileMenuOpen ? "✕" : "☰"}
            </span>
          </button>

        </div>
      </nav>

      {/* Mobile and Tablet Navigation */}
      {mobileMenuOpen && (
        <div
          id="mobile-navigation"
          className="border-t border-orange-100 bg-white px-5 pb-5 pt-3 shadow-lg xl:hidden"
        >
          <div className="mx-auto flex max-w-[1440px] flex-col gap-1">

            {/* Mobile Navigation Links */}
            <Suspense
              fallback={
                <NavigationLinks
                  pathname={null}
                  mobile
                  onNavigate={() =>
                    setMobileMenuOpen(false)
                  }
                />
              }
            >
              <PathnameNavigation
                mobile
                onNavigate={() =>
                  setMobileMenuOpen(false)
                }
              />
            </Suspense>

            {/* Mobile Owner Dashboard */}
            {isOwner && (
              <Link
                href="/owner/dashboard"
                onClick={() =>
                  setMobileMenuOpen(false)
                }
                className="mt-2 flex w-full items-center gap-3 rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange-600"
              >
                <span className="text-lg">📊</span>
                <span>Owner Dashboard</span>
              </Link>
            )}

            {/* Mobile Delivery Partner Dashboard */}
            {isDeliveryPartner && (
              <Link
                href="/delivery/dashboard"
                onClick={() =>
                  setMobileMenuOpen(false)
                }
                className="mt-2 flex w-full items-center gap-3 rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange-600"
              >
                <span className="text-lg">🛵</span>
                <span>Delivery Dashboard</span>
              </Link>
            )}

            {/* Mobile Authentication and Admin Dashboard */}
            <div className="mt-4 border-t border-gray-100 pt-4">
              <AuthNav />
            </div>

          </div>
        </div>
      )}
    </header>
  );
}
