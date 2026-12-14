
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  useState,
  useEffect,
  useRef,
} from "react";

import {
  UserRound,
  ChevronDown,
  LogOut,
  Package,
  Heart,
  LogIn,
  UserPlus,
  LayoutDashboard,
} from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { logoutUser } from "@/services/authService";

export default function AuthNav() {
  const router = useRouter();

  const { user, authLoading, clearUser } =
    useAuth();

  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] =
    useState(false);

  const [error, setError] = useState("");

  const containerRef =
    useRef<HTMLDivElement>(null);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!open) return;

    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(
          event.target as Node,
        )
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener(
      "mousedown",
      handleOutsideClick,
    );

    document.addEventListener(
      "keydown",
      handleEscape,
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick,
      );

      document.removeEventListener(
        "keydown",
        handleEscape,
      );
    };
  }, [open]);

  // Logout
  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);
    setError("");

    try {
      await logoutUser();

      setOpen(false);
      clearUser();

      router.replace("/login");
      router.refresh();
    } catch (err) {
      console.error("Logout failed:", err);

      setError(
        "Unable to logout. Please try again.",
      );
    } finally {
      setLoggingOut(false);
    }
  }

  if (authLoading) {
    return (
      <span className="animate-pulse text-xs text-gray-500">
        Checking session...
      </span>
    );
  }

  // Guest navigation
  if (!user) {
    return (
      <div className="flex items-center gap-2">

        <Link
          href="/login"
          className="inline-flex items-center gap-2 rounded-xl border border-orange-200 px-4 py-2.5 text-sm font-semibold text-orange-600 transition-all hover:bg-orange-50"
        >
          <LogIn size={16} />
          Login
        </Link>

        <Link
          href="/register"
          className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-orange-600 hover:shadow-md hover:shadow-orange-500/20"
        >
          <UserPlus size={16} />
          Register
        </Link>
      </div>
    );
  }

  const accountLinks = [
    {
      name: "My Profile",
      href: "/profile",
      icon: UserRound,
    },
    {
      name: "My Orders",
      href: "/orders",
      icon: Package,
    },
    {
      name: "My Favorites",
      href: "/favorites",
      icon: Heart,
    },
  ];

  if (user.role === "admin") {
    accountLinks.push({
      name: "Admin Dashboard",
      href: "/admin",
      icon: LayoutDashboard,
    });
  }

  if (user.role === "restaurant_owner") {
    accountLinks.push({
      name: "Owner Dashboard",
      href: "/owner/dashboard",
      icon: LayoutDashboard,
    });
  }

  if (user.role === "delivery_partner") {
    accountLinks.push({
      name: "Delivery Dashboard",
      href: "/delivery/dashboard",
      icon: LayoutDashboard,
    });
  }

  return (
    <div ref={containerRef} className="relative">

      {/* Account dropdown trigger */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="group flex w-full items-center gap-2.5 rounded-xl border border-orange-100 bg-white px-2.5 py-2 text-left transition-all duration-300 hover:border-orange-300 hover:bg-orange-50"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-600">
          <UserRound size={19} />
        </span>

        <span className="min-w-0 flex-1">
          <span className="block max-w-[140px] truncate text-sm font-bold text-gray-800">
            Hi, {user.name}
          </span>

          <span className="block text-[10px] font-medium text-gray-500">
            My Account
          </span>
        </span>

        <ChevronDown
          size={16}
          className={`shrink-0 text-orange-500 transition-transform duration-300 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Account dropdown */}
      {open && (
        <div className="relative z-[80] mt-2 w-full animate-fade-in rounded-2xl border border-orange-100 bg-white p-2 shadow-xl lg:absolute lg:right-0 lg:top-full lg:w-64">

          {/* User information */}
          <div className="mb-2 rounded-xl bg-orange-50 p-3">

            <p className="truncate text-sm font-bold text-gray-900">
              {user.name}
            </p>

            <p className="mt-1 text-xs capitalize text-orange-600">
              {user.role.replaceAll("_", " ")}
            </p>
          </div>

          {/* Account navigation */}
          {accountLinks.map((link) => {
            const Icon = link.icon;

            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="group flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-gray-700 transition-all hover:bg-orange-50 hover:text-orange-600"
              >
                <Icon
                  size={18}
                  className="text-orange-500 transition-transform group-hover:scale-110"
                />

                {link.name}
              </Link>
            );
          })}

          <div className="my-2 border-t border-gray-100" />

          {/* Logout */}
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <LogOut size={18} />

            {loggingOut
              ? "Logging out..."
              : "Logout"}
          </button>

          {error && (
            <p
              role="alert"
              className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-600"
            >
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
