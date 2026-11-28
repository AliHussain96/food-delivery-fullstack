"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { checkFavorite, addFavorite, removeFavorite } from "@/services/favoriteService";
interface FavoriteButtonProps {
  restaurantId: string;
  onRemoved?: (restaurantId: string) => void;
}
export default function FavoriteButton(props: FavoriteButtonProps) {
  const { user, authLoading } = useAuth();
  return <FavoriteButtonContent key={JSON.stringify([props.restaurantId, user?._id, authLoading])} {...props} />;
}
function FavoriteButtonContent({ restaurantId, onRemoved }: FavoriteButtonProps) {
  const router = useRouter();
  const { user, authLoading } = useAuth();
  const userId = user?._id;
  const [isFavorite, setIsFavorite] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(Boolean(userId) || authLoading);
  const [error, setError] = useState("");
  useEffect(() => {
    if (authLoading || !userId) return;
    let active = true;
    checkFavorite(restaurantId).then(result => {
      if (active) setIsFavorite(result);
    }).catch(() => {
      if (active) setError("Unable to load favorite status");
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, [restaurantId, userId, authLoading]);
  async function handleToggle() {
    if (loading || checking || authLoading) return;
    if (!user) { router.push("/login"); return; }
    setLoading(true);
    setError("");
    try {
      if (isFavorite) {
        await removeFavorite(restaurantId);
        setIsFavorite(false);
        onRemoved?.(restaurantId);
      } else {
        await addFavorite(restaurantId);
        setIsFavorite(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update favorite");
    } finally { setLoading(false); }
  }
  return (
    <div className="flex flex-col items-center gap-1">
      <button type="button" onClick={handleToggle} disabled={loading || checking || authLoading}
        aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
        aria-pressed={isFavorite}
        title={isFavorite ? "Remove from favorites" : "Add to favorites"}
        className={`flex h-11 w-11 items-center justify-center rounded-full border bg-white text-2xl shadow-md transition hover:scale-110 disabled:cursor-wait disabled:opacity-60 ${isFavorite ? "border-red-200 text-red-500" : "border-gray-200 text-gray-400 hover:text-red-500"}`}>
        {loading || checking ? <span className="text-sm">...</span> : isFavorite ? "♥" : "♡"}
      </button>
      {error && <span role="alert" className="max-w-32 rounded bg-white p-1 text-center text-xs text-red-600">{error}</span>}
    </div>
  );
}
