"use client";
import { useEffect, useRef, useState } from "react";
import RestaurantCard from "@/components/RestaurantCard";
import { useAuth } from "@/context/AuthContext";
import { getRestaurantRecommendations } from "@/services/recommendationService";
import type { Restaurant } from "@/types/restaurant";
interface RecommendedRestaurantsProps { restaurantId: string; }
export default function RecommendedRestaurants(props: RecommendedRestaurantsProps) {
  const { user, authLoading } = useAuth();
  return <RecommendedRestaurantsContent key={JSON.stringify([props.restaurantId, user?._id, authLoading])} {...props} />;
}
function RecommendedRestaurantsContent({ restaurantId }: RecommendedRestaurantsProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || shouldLoad) return;
    if (typeof IntersectionObserver === "undefined") {
      const frame = requestAnimationFrame(() => setShouldLoad(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setShouldLoad(true);
        observer.disconnect();
      }
    }, { root: null, rootMargin: "400px", threshold: 0 });
    observer.observe(section);
    return () => observer.disconnect();
  }, [shouldLoad]);
  useEffect(() => {
    if (!shouldLoad) return;
    let active = true;
    getRestaurantRecommendations(restaurantId).then(data => {
      if (active) setRestaurants(data);
    }).catch(err => {
      if (active) setError(err instanceof Error ? err.message : "Failed to load recommendations");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [restaurantId, shouldLoad]);
  return (
    <section ref={sectionRef} id="recommendations" className="mt-14">
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-gray-900">✨ Recommended For You</h2>
        <p className="mt-2 text-gray-600">Discover restaurants based on your preferences and customer ratings.</p>
      </div>
      {!shouldLoad || loading ? (
        <div role="status" aria-label="Loading recommendations" className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map(item => (
            <div key={item} className="overflow-hidden rounded-3xl border border-orange-100 bg-white">
              <div className="h-56 animate-pulse bg-gray-200" />
              <div className="space-y-4 p-6">
                <div className="h-6 w-3/4 animate-pulse rounded bg-gray-200" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-gray-200" />
                <div className="h-12 animate-pulse rounded bg-gray-100" />
                <div className="h-10 animate-pulse rounded bg-gray-100" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? <p role="alert" className="text-red-500">{error}</p> : restaurants.length === 0 ? (
        <p className="text-gray-500">No recommendations available yet.</p>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {restaurants.map(restaurant => <RestaurantCard key={restaurant._id} restaurant={restaurant} />)}
        </div>
      )}
    </section>
  );
}
