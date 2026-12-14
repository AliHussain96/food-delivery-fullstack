
"use client";

import { Suspense, useState } from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Utensils,
  House,
  Heart,
  ShoppingCart,
  Package,
  LayoutDashboard,
  Menu,
  X,
} from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";

import AuthNav from "./AuthNav";
import LocationSelector from "./LocationSelector";
import NavbarSearch from "./NavbarSearch";
import NotificationBell from "./notifications/NotificationBell";

// ======================================
// NAVIGATION LINKS
// ======================================

const navLinks = [
  {
    name: "Home",
    href: "/",
    icon: House,
  },
  {
    name: "Restaurants",
    href: "/restaurants",
    icon: Utensils,
  },
  {
    name: "Favorites",
    href: "/favorites",
    icon: Heart,
  },
  {
    name: "Orders",
    href: "/orders",
    icon: Package,
  },
];

interface NavigationProps {
  pathname: string | null;
  mobile?: boolean;
  onNavigate?: () => void;
}

// ======================================
// NAVIGATION COMPONENT
// ======================================

function NavigationLinks({
  pathname,
  mobile = false,
  onNavigate,
}: NavigationProps) {
  const { user } = useAuth();

  const links = [...navLinks];

  // Mobile cart navigation
  if (mobile) {
    links.push({
      name: "Cart",
      href: "/cart",
      icon: ShoppingCart,
    });
  }

  // Restaurant owner dashboard
  if (user?.role === "restaurant_owner") {
    links.push({
      name: mobile
        ? "Owner Dashboard"
        : "Dashboard",
      href: "/owner/dashboard",
      icon: LayoutDashboard,
    });
  }

  // Delivery partner dashboard
  if (user?.role === "delivery_partner") {
    links.push({
      name: "Delivery Dashboard",
      href: "/delivery/dashboard",
      icon: LayoutDashboard,
    });
  }

  // Admin dashboard
  if (user?.role === "admin") {
    links.push({
      name: "Admin Dashboard",
      href: "/admin",
      icon: LayoutDashboard,
    });
  }

  // Identify active navigation link
  function isActive(href: string) {
    return href === "/"
      ? pathname === "/"
      : pathname === href ||
          pathname?.startsWith(`${href}/`);
  }

  return (
    <>
      {links.map((link) => {
        const active = isActive(link.href);

        const Icon = link.icon;

        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={onNavigate}
            aria-current={
              active ? "page" : undefined
            }
            className={`group relative flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-300 ${
              active
                ? "bg-orange-100 text-orange-600"
                : "text-gray-600 hover:bg-orange-50 hover:text-orange-600"
            } ${
              mobile ? "w-full py-3" : ""
            }`}
          >
            <Icon
              size={18}
              className="transition-transform duration-300 group-hover:-translate-y-0.5"
            />

            <span>{link.name}</span>

            {/* Animated underline */}
            {!mobile && (
              <span
                className={`absolute bottom-0 left-4 right-4 h-0.5 rounded-full bg-orange-500 transition-transform duration-300 ${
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

// ======================================
// PATHNAME NAVIGATION
// ======================================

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

// ======================================
// PAGE-SPECIFIC SEARCH
// ======================================

function PageSearch({
  onSearch,
}: {
  onSearch?: () => void;
}) {
  const pathname = usePathname();

  // Show search only on Home and Restaurants
  const showSearch =
    pathname === "/" ||
    pathname === "/restaurants";

  // Hide search on all other pages
  if (!showSearch) {
    return null;
  }

  return (
    <div className="w-full lg:w-[320px] lg:shrink-0 xl:w-[400px]">
      <NavbarSearch
        key={pathname}
        onSearch={onSearch}
      />
    </div>
  );
}

// ======================================
// MAIN NAVBAR
// ======================================

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] =
    useState(false);

  const { user } = useAuth();

  const { totalItems } = useCart();

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  return (
    <header className="sticky top-0 z-50 border-b border-orange-100 bg-white/95 shadow-sm backdrop-blur-xl">

      {/* =================================
          FIRST LAYER
      ================================= */}

      <div className="border-b border-orange-100/70">

        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">

          {/* FoodNest Logo */}
          <Link
            href="/"
            onClick={closeMobileMenu}
            className="group flex shrink-0 items-center gap-2.5"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-md shadow-orange-500/20 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105">

              <Utensils size={23} />

            </span>

            <div>

              <span className="block font-heading text-2xl font-extrabold leading-tight tracking-tight text-orange-600">
                Food
                <span className="text-gray-900">
                  Nest
                </span>
              </span>

              <span className="hidden text-[10px] font-medium tracking-wide text-gray-500 sm:block">
                Fresh food. Happy mood.
              </span>

            </div>
          </Link>

          {/* Delivery Location */}
          <div className="order-last w-full md:order-none md:w-auto">

            <LocationSelector />

          </div>

          {/* Account Actions */}
          <div className="flex items-center gap-2 sm:gap-4">

            {/* Real-time Notifications */}
            {user && <NotificationBell />}

            {/* Shopping Cart */}
            <Link
              href="/cart"
              onClick={closeMobileMenu}
              aria-label={`Cart, ${totalItems} items`}
              className="group relative flex h-11 items-center justify-center gap-2 rounded-xl border border-orange-100 bg-orange-50 px-3 text-orange-600 transition-all duration-300 hover:border-orange-300 hover:bg-orange-100"
            >
              <ShoppingCart
                size={21}
                className="transition-transform duration-300 group-hover:scale-110"
              />

              <span className="hidden text-sm font-semibold sm:block">
                Cart
              </span>

              {/* Live Cart Quantity */}
              {totalItems > 0 && (
                <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-orange-600 px-1 text-[10px] font-bold text-white">

                  {totalItems > 99
                    ? "99+"
                    : totalItems}

                </span>
              )}
            </Link>

            {/* Desktop Authentication */}
            <div className="hidden lg:block">

              <AuthNav />

            </div>

            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() =>
                setMobileMenuOpen(
                  (previous) => !previous,
                )
              }
              aria-label={
                mobileMenuOpen
                  ? "Close navigation menu"
                  : "Open navigation menu"
              }
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-orange-100 bg-orange-50 text-orange-600 transition-all duration-300 hover:bg-orange-100 active:scale-95 lg:hidden"
            >
              {mobileMenuOpen ? (
                <X size={23} />
              ) : (
                <Menu size={23} />
              )}
            </button>

          </div>

        </div>

      </div>

      {/* =================================
          SECOND LAYER
      ================================= */}

      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 empty:hidden sm:px-6 lg:px-8">

        {/* Desktop Navigation */}
        <nav
          aria-label="Main navigation"
          className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto py-2.5 lg:flex"
        >
          <Suspense
            fallback={
              <NavigationLinks
                pathname={null}
              />
            }
          >
            <PathnameNavigation />
          </Suspense>

        </nav>

        {/* Page-Specific Search Bar */}
        <Suspense fallback={null}>

          <SearchSection
            onSearch={closeMobileMenu}
          />

        </Suspense>

      </div>

      {/* =================================
          MOBILE NAVIGATION
      ================================= */}

      {mobileMenuOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className="max-h-[60dvh] animate-fade-in overflow-y-auto border-t border-orange-100 bg-white px-4 pb-5 pt-3 shadow-lg lg:hidden"
        >
          <div className="flex flex-col gap-1">

            {/* Mobile Navigation Links */}
            <Suspense
              fallback={
                <NavigationLinks
                  pathname={null}
                  mobile
                  onNavigate={closeMobileMenu}
                />
              }
            >
              <PathnameNavigation
                mobile
                onNavigate={closeMobileMenu}
              />
            </Suspense>

            {/* Mobile Authentication */}
            <div className="mt-3 border-t border-orange-100 pt-4">

              <AuthNav />

            </div>

          </div>
        </nav>
      )}

    </header>
  );
}

// ======================================
// SEARCH SECTION WRAPPER
// ======================================

function SearchSection({
  onSearch,
}: {
  onSearch?: () => void;
}) {
  const pathname = usePathname();

  const showSearch =
    pathname === "/" ||
    pathname === "/restaurants";

  if (!showSearch) {
    return null;
  }

  return (
    <div className="w-full py-2.5 lg:w-auto">

      <PageSearch onSearch={onSearch} />

    </div>
  );
}
