
import type { Metadata } from "next";

import {
  Inter,
  Poppins,
  Geist_Mono,
} from "next/font/google";

import "./globals.css";

import Navbar from "@/components/Navbar";

import {
  CartProvider,
} from "@/context/CartContext";

import {
  AuthProvider,
} from "@/context/AuthContext";

import {
  LocationProvider,
} from "@/context/LocationContext";

import {
  SocketProvider,
} from "@/context/SocketContext";

// ======================================
// BODY FONT
// ======================================

const inter = Inter({
  variable: "--font-inter",

  subsets: ["latin"],

  display: "swap",
});

// ======================================
// HEADING FONT
// ======================================

const poppins = Poppins({
  variable: "--font-poppins",

  subsets: ["latin"],

  weight: [
    "400",
    "500",
    "600",
    "700",
    "800",
  ],

  display: "swap",
});

// ======================================
// MONOSPACE FONT
// ======================================

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",

  subsets: ["latin"],

  display: "swap",
});

// ======================================
// WEBSITE METADATA
// ======================================

export const metadata: Metadata = {
  title: {
    default:
      "FoodNest | Delicious Food Delivered Fresh",

    template: "%s | FoodNest",
  },

  description:
    "Discover your favorite restaurants, explore delicious menus, and order fresh food online with FoodNest.",

  applicationName: "FoodNest",

  keywords: [
    "FoodNest",
    "Food Delivery",
    "Online Food Ordering",
    "Restaurants",
    "Udaipur",
    "Food Delivery Udaipur",
  ],

  openGraph: {
    title:
      "FoodNest | Delicious Food Delivered Fresh",

    description:
      "Discover restaurants and order your favorite food online.",

    siteName: "FoodNest",

    type: "website",

    locale: "en_IN",
  },
};

// ======================================
// ROOT LAYOUT
// ======================================

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`
          ${inter.variable}
          ${poppins.variable}
          ${geistMono.variable}
          min-h-screen
          bg-background
          text-foreground
          font-sans
          antialiased
        `}
      >
        <AuthProvider>
          <SocketProvider>
            <LocationProvider>
              <CartProvider>

                {/* Global navigation */}

                <Navbar />

                {/* Application pages */}

                {children}

              </CartProvider>
            </LocationProvider>
          </SocketProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
