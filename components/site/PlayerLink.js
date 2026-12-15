import Link from "next/link";

// A player's name linking to their public profile. No prefetch: these pages are
// rendered on the server, so prefetching every visible name would run a
// function per player.
export default function PlayerLink({ id, children, className = "" }) {
  if (!id) return <span className={className}>{children}</span>;
  return (
    <Link href={`/player/${id}`} prefetch={false} className={`hover:underline decoration-gold decoration-2 underline-offset-2 ${className}`}>
      {children}
    </Link>
  );
}
