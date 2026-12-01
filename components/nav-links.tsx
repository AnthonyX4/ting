"use client"; // needs usePathname(), which only works in the browser

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/review", label: "Review" },
  { href: "/decks", label: "Decks" },
  { href: "/add", label: "Add words" },
  { href: "/bank", label: "Word bank" },
  { href: "/listen", label: "Listening" },
];

export function NavLinks() {
  const pathname = usePathname();

  return (
    <div className="flex flex-col gap-0.5">
      {LINKS.map(({ href, label }) => {
        const current = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={`rounded-lg px-2.5 py-2 ${
              current ? "bg-accent-soft font-semibold text-accent" : "text-ink hover:bg-bg"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
