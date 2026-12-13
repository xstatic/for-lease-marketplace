import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Heart, Home, Menu, UserRound, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { MarketChrome } from "@/lib/listing-rules";
import { useFavorites } from "@/hooks/use-saved-listings";
import { Button } from "./ui/button";
import { MarketLogo } from "./MarketLogo";

export function SiteHeader({ chrome, wide = false }: { chrome: MarketChrome; wide?: boolean }) {
  const [menu, setMenu] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const { favorites } = useFavorites();
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(Boolean(session)));
    return () => sub.subscription.unsubscribe();
  }, []);
  const links = (
    <>
      <Button variant="ghost" size="sm" asChild>
        <Link to="/search" search={{ category: "residential" }}>Residential</Link>
      </Button>
      <Button variant="ghost" size="sm" asChild>
        <Link to="/search" search={{ category: "commercial" }}>Commercial</Link>
      </Button>
      <Button variant="ghost" size="sm" asChild>
        <Link to="/" hash="neighborhoods">Neighborhoods</Link>
      </Button>
      <Button variant="ghost" size="sm" asChild>
        <Link to="/saved">
          <Heart />
          Saved{favorites.length ? ` (${favorites.length})` : ""}
        </Link>
      </Button>
      <Button asChild>
        <Link to="/account">List Your Property</Link>
      </Button>
      <Button variant="outline" asChild>
        <Link to="/account">
          <UserRound />
          {signedIn ? "My Account" : "Sign In"}
        </Link>
      </Button>
    </>
  );
  return (
    <header className="border-b border-border bg-background">
      <div className={`mx-auto flex items-center justify-between gap-4 px-5 py-4 lg:px-8 ${wide ? "" : "max-w-7xl"}`}>
        <Link to="/" aria-label={`${chrome.shortName} homepage`} className="min-w-0">
          <MarketLogo domainLabel={chrome.domainLabel} shortName={chrome.shortName} />
        </Link>
        <nav aria-label="Main navigation" className="hidden items-center gap-3 text-xs font-semibold lg:flex">
          {links}
        </nav>
        <Button
          variant="ghost"
          size="icon"
          aria-label={menu ? "Close menu" : "Open menu"}
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
          className="lg:hidden"
        >
          {menu ? <X /> : <Menu />}
        </Button>
      </div>
      {menu && (
        <nav aria-label="Mobile navigation" onClick={() => setMenu(false)} className="grid gap-2 border-t border-border px-5 py-4 lg:hidden">
          {links}
        </nav>
      )}
    </header>
  );
}

export function SiteFooter({ chrome }: { chrome: MarketChrome }) {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 md:grid-cols-[2fr_1fr_1fr] lg:px-8">
        <div>
          <MarketLogo domainLabel={chrome.domainLabel} shortName={chrome.shortName} />
          <p className="mt-4 max-w-sm text-xs leading-relaxed text-muted-foreground">
            Residential and commercial leasing in {chrome.shortName}.
          </p>
          <p className="mt-3 text-xs text-muted-foreground">Owned and operated by X-Static Media Group.</p>
        </div>
        <div>
          <h3 className="text-sm font-bold">Explore</h3>
          <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
            <Link to="/search" search={{ category: "residential" }}>Residential Rentals</Link>
            <Link to="/search" search={{ category: "commercial" }}>Commercial Leases</Link>
            <Link to="/" hash="neighborhoods">Neighborhoods</Link>
            <Link to="/saved">Saved & Recently Viewed</Link>
            <Link to="/account">Your Account</Link>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-bold">Our Markets</h3>
          {chrome.directory.length ? (
            <div className="mt-3 grid gap-2 text-xs">
              {chrome.directory.map((m) => (
                <a key={m.hostname} href={`https://${m.hostname}/`}>
                  {m.name}
                </a>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">No markets are publicly open yet.</p>
          )}
        </div>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 px-5 py-5 text-[10px] text-muted-foreground lg:px-8">
          <p>© {new Date().getFullYear()} X-Static Media Group. All rights reserved. Part of the <a href="https://forleaseinflorida.com" className="underline">For Lease In Florida</a> rental network.</p>
          <p className="flex items-center gap-2">
            <Home className="size-3" />
            Equal Housing Opportunity
          </p>
        </div>
      </div>
    </footer>
  );
}
