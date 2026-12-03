import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  Home,
  Building2,
  Search,
  ChevronDown,
  UserRound,
  MapPin,
  CalendarDays,
  ArrowRight,
  Menu,
  X,
  UsersRound,
  Waves,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "./ui/button";
import { MarketLogo } from "./MarketLogo";
import { PropertyCard } from "./PropertyCard";
import type { HomepageData } from "@/lib/homepage.functions";
import hero from "@/assets/home/hero.jpg.asset.json";
import townhome from "@/assets/home/townhome.jpg.asset.json";
import river from "@/assets/home/riverfront.jpg.asset.json";
import retail from "@/assets/home/retail.jpg.asset.json";

export function DaytonaHomepage({ data }: { data: HomepageData }) {
  const [category, setCategory] = useState<"residential" | "commercial">("residential");
  const [menu, setMenu] = useState(false),
    [signedIn, setSignedIn] = useState(false);
  const [price, setPrice] = useState(""),
    [beds, setBeds] = useState(""),
    [baths, setBaths] = useState(""),
    [type, setType] = useState(""),
    [size, setSize] = useState(""),
    [rate, setRate] = useState("");
  const [filter, setFilter] = useState<{
    category: string;
    price: number;
    beds: number;
    baths: number;
    type: string;
    size: number;
    rate: string;
  } | null>(null);
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) =>
      setSignedIn(Boolean(session)),
    );
    return () => sub.subscription.unsubscribe();
  }, []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFilter({
      category,
      price: Number(price),
      beds: Number(beds),
      baths: Number(baths),
      type,
      size: Number(size),
      rate,
    });
    document
      .getElementById(category)
      ?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start",
      });
  };
  const changeCategory = (v: "residential" | "commercial") => {
    setCategory(v);
    setPrice("");
    setFilter(null);
  };
  const selectClass =
    "mt-1 w-full min-w-0 rounded border border-input bg-background px-2 py-2 text-xs font-medium text-foreground focus:outline-hidden focus:ring-2 focus:ring-ring";
  const listingsFor = (cat: string) =>
    data.listings
      .filter((l) => l.category === cat)
      .filter(
        (l) =>
          !filter ||
          filter.category !== cat ||
          ((cat === "commercial"
            ? (!filter.type || l.property_type === filter.type) &&
              (!filter.size || (l.square_feet ?? 0) >= filter.size) &&
              (!filter.rate ||
                l.listing_arrangements.some(
                  (a) => a.price_basis === "per_sq_ft" && a.billing_period === filter.rate,
                ))
            : (!filter.beds || (l.bedrooms ?? 0) >= filter.beds) &&
              (!filter.baths || (l.bathrooms ?? 0) >= filter.baths)) &&
            (!filter.price ||
              l.listing_arrangements.some(
                (a) =>
                  a.price_basis === "total" &&
                  a.billing_period === "month" &&
                  a.price_amount <= filter.price,
              ))),
      );
  return (
    <div className="bg-background font-sans text-foreground">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 lg:px-8">
          <Link to="/" aria-label="Daytona Beach homepage">
            <MarketLogo />
          </Link>
          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-5 text-xs font-semibold lg:flex"
          >
            <Button variant="ghost" size="sm" asChild>
              <a href="#residential">
                Browse <ChevronDown />
              </a>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <a href="#neighborhoods">
                Neighborhoods <ChevronDown />
              </a>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/account">For Landlords</Link>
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
          <nav
            aria-label="Mobile navigation"
            className="grid gap-2 border-t border-border px-5 py-4 lg:hidden"
          >
            <Button variant="ghost" asChild>
              <a href="#residential" onClick={() => setMenu(false)}>
                Browse
              </a>
            </Button>
            <Button variant="ghost" asChild>
              <a href="#neighborhoods" onClick={() => setMenu(false)}>
                Neighborhoods
              </a>
            </Button>
            <Button variant="ghost" asChild>
              <Link to="/account">For Landlords</Link>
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
          </nav>
        )}
      </header>
      <main>
        <section className="relative isolate overflow-hidden">
          <img
            src={hero.url}
            alt="Florida Atlantic coastline at golden hour"
            fetchPriority="high"
            className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
          />
          <div className="hero-shade absolute inset-0 -z-10" />
          <div className="mx-auto max-w-7xl px-5 pb-10 pt-12 sm:pt-14 lg:px-8 lg:pt-16">
            <h1 className="max-w-2xl font-display text-[42px] font-bold leading-[1.02] text-marine sm:text-6xl">
              Find your next
              <br />
              space in
              <br />
              <em className="font-normal">Daytona Beach</em>
            </h1>
            <p className="mt-5 max-w-sm text-sm font-medium leading-relaxed text-marine">
              Residential and commercial rentals in
              <br className="hidden sm:block" /> Daytona Beach and the surrounding coast.
            </p>
            <form
              onSubmit={submit}
              className="mx-auto mt-10 max-w-5xl rounded-md bg-background p-3 shadow-search sm:p-4"
            >
              <div role="tablist" aria-label="Property category" className="grid grid-cols-2 gap-2">
                {(["residential", "commercial"] as const).map((cat) => (
                  <Button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={category === cat}
                    onClick={() => changeCategory(cat)}
                    variant={category === cat ? "default" : "secondary"}
                    className={`h-auto gap-3 py-3 ${category === cat ? "bg-marine text-primary-foreground hover:bg-marine/90" : ""}`}
                  >
                    {cat === "residential" ? (
                      <Home className="size-6!" />
                    ) : (
                      <Building2 className="size-6!" />
                    )}
                    <span className="text-left">
                      <span className="block text-sm font-bold capitalize sm:text-base">{cat}</span>
                      <span className="block whitespace-normal text-[9px] sm:text-[11px]">
                        {cat === "residential"
                          ? "Homes, Condos & Apartments"
                          : "Office, Retail & Flex Space"}
                      </span>
                    </span>
                  </Button>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-2 items-end gap-3 md:grid-cols-[1.2fr_1fr_.9fr_.9fr_1.3fr]">
                <label className="min-w-0 text-[10px] font-bold">
                  Neighborhood
                  <select aria-label="Neighborhood" className={selectClass}>
                    <option value="">All Neighborhoods</option>
                    {data.areas.map((a) => (
                      <option key={a.slug} value={a.slug}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                {category === "residential" ? (
                  <>
                    <label className="text-[10px] font-bold">
                      Price Range
                      <select
                        aria-label="Price Range"
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        className={selectClass}
                      >
                        <option value="">Any Price</option>
                        <option value="2500">Up to $2,500 / mo</option>
                        <option value="3000">Up to $3,000 / mo</option>
                        <option value="5000">Up to $5,000 / mo</option>
                      </select>
                    </label>
                    <label className="text-[10px] font-bold">
                      Beds
                      <select
                        aria-label="Beds"
                        value={beds}
                        onChange={(e) => setBeds(e.target.value)}
                        className={selectClass}
                      >
                        <option value="">Any</option>
                        {[1, 2, 3, 4].map((n) => (
                          <option key={n} value={n}>
                            {n}+
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[10px] font-bold">
                      Baths
                      <select
                        aria-label="Baths"
                        value={baths}
                        onChange={(e) => setBaths(e.target.value)}
                        className={selectClass}
                      >
                        <option value="">Any</option>
                        {[1, 2, 3].map((n) => (
                          <option key={n} value={n}>
                            {n}+
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                ) : (
                  <>
                    <label className="text-[10px] font-bold">
                      Property Type
                      <select
                        aria-label="Property Type"
                        value={type}
                        onChange={(e) => setType(e.target.value)}
                        className={selectClass}
                      >
                        <option value="">All Types</option>
                        <option value="office">Office</option>
                        <option value="mixed_use">Retail / Mixed-use</option>
                        <option value="flex_warehouse">Flex / Warehouse</option>
                      </select>
                    </label>
                    <label className="text-[10px] font-bold">
                      Minimum Area
                      <select
                        aria-label="Minimum Area"
                        value={size}
                        onChange={(e) => setSize(e.target.value)}
                        className={selectClass}
                      >
                        <option value="">Any Size</option>
                        <option value="1000">1,000 Sq Ft</option>
                        <option value="3000">3,000 Sq Ft</option>
                        <option value="5000">5,000 Sq Ft</option>
                      </select>
                    </label>
                    <label className="text-[10px] font-bold">
                      Rate Basis
                      <select
                        aria-label="Rate Basis"
                        value={rate}
                        onChange={(e) => setRate(e.target.value)}
                        className={selectClass}
                      >
                        <option value="">All Billing Periods</option>
                        <option value="year">Annual $ / SF</option>
                        <option value="month">Monthly $ / SF</option>
                      </select>
                    </label>
                  </>
                )}
                <Button type="submit" className="col-span-2 h-10 md:col-span-1">
                  <Search />
                  Search Listings
                </Button>
              </div>
            </form>
          </div>
        </section>
        <section className="border-y border-border bg-secondary">
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-5 px-5 py-6 md:grid-cols-4 lg:px-8">
            {[
              { icon: MapPin, text: "Prime Daytona Beach Locations" },
              { icon: CalendarDays, text: "Residential & Commercial Lease Opportunities" },
              { icon: UsersRound, text: "Direct Landlord & Agent Listings" },
              { icon: Waves, text: "Local Spaces. Coastal Living." },
            ].map((v) => (
              <div key={v.text} className="flex items-center gap-3">
                <v.icon className="size-7 shrink-0 text-primary" strokeWidth={1.5} />
                <p className="max-w-44 text-[11px] font-semibold leading-snug sm:text-xs">
                  {v.text}
                </p>
              </div>
            ))}
          </div>
        </section>
        <div className="mx-auto max-w-7xl space-y-10 px-5 py-10 lg:px-8">
          {(["residential", "commercial"] as const).map((cat) => {
            const rows = listingsFor(cat).slice(0, 3);
            return (
              <section key={cat} id={cat} className="scroll-mt-6">
                <div className="mb-5 flex items-end justify-between gap-4">
                  <h2 className="font-display text-2xl font-bold sm:text-3xl">
                    Featured {cat === "residential" ? "Residential Rentals" : "Commercial Leases"}
                  </h2>
                  <Button
                    variant="link"
                    size="sm"
                    disabled
                    title="Full search results are reserved for Gate 3"
                    className="hidden px-0 sm:flex"
                  >
                    View All {cat === "residential" ? "Residential" : "Commercial"}
                    <ArrowRight />
                  </Button>
                </div>
                {rows.length ? (
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {rows.map((l) => (
                      <PropertyCard key={l.id} listing={l} />
                    ))}
                  </div>
                ) : (
                  <div className="border-y border-border py-10 text-sm text-muted-foreground">
                    No properties match these selections.
                    <Button variant="link" onClick={() => setFilter(null)}>
                      Clear filters
                    </Button>
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <section id="neighborhoods" className="scroll-mt-6 bg-coastal">
          <div className="mx-auto grid max-w-7xl gap-7 px-5 py-10 lg:grid-cols-[1fr_2.4fr] lg:px-8">
            <div>
              <h2 className="font-display text-3xl font-bold leading-tight">
                Explore Daytona Beach Neighborhoods
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                Discover the unique character, lifestyle and coastal charm of Daytona Beach’s
                communities.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { name: "Oceanfront", image: hero },
                { name: "Mainland", image: townhome },
                { name: "Riverfront", image: river },
                { name: "Historic Beach Street", image: retail },
              ].map((n) => (
                <figure key={n.name} className="relative aspect-[4/5] overflow-hidden rounded-md">
                  <img
                    src={n.image.url}
                    alt={`Illustrative ${n.name.toLowerCase()} setting`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <figcaption className="absolute inset-x-0 bottom-0 bg-marine/85 px-3 py-3 text-xs font-semibold text-primary-foreground">
                    {n.name}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 md:grid-cols-[2fr_1fr_1fr] lg:px-8">
          <div>
            <MarketLogo />
            <p className="mt-4 max-w-sm text-xs leading-relaxed text-muted-foreground">
              Residential and commercial leasing in Daytona Beach.
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Owned and operated by X-Static Media Group.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold">Explore</h3>
            <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
              <a href="#residential">Residential Rentals</a>
              <a href="#commercial">Commercial Leases</a>
              <a href="#neighborhoods">Neighborhoods</a>
              <Link to="/account">Your Account</Link>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-bold">Our Markets</h3>
            {data.directory.length ? (
              <div className="mt-3 grid gap-2 text-xs">
                {data.directory.map((m) => (
                  <a key={m.hostname} href={`https://${m.hostname}/`}>
                    {m.name}
                  </a>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">
                No markets are publicly open yet.
              </p>
            )}
          </div>
        </div>
        <div className="border-t border-border">
          <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 px-5 py-5 text-[10px] text-muted-foreground lg:px-8">
            <p>© {new Date().getFullYear()} X-Static Media Group. All rights reserved.</p>
            <p className="flex items-center gap-2">
              <Home className="size-3" />
              Equal Housing Opportunity
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
