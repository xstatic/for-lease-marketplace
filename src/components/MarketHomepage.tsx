import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Home, Building2, Search, MapPin, CalendarDays, ArrowRight, UsersRound, Waves } from "lucide-react";
import { Button } from "./ui/button";
import { PropertyCard } from "./PropertyCard";
import { SiteHeader, SiteFooter } from "./SiteChrome";
import type { HomepageData } from "@/lib/homepage.functions";
import { NEIGHBORHOODS, COMMERCIAL_TYPES } from "@/lib/market-content";
import hero from "@/assets/home/hero.jpg.asset.json";
import townhome from "@/assets/home/townhome.jpg.asset.json";
import river from "@/assets/home/riverfront.jpg.asset.json";
import retail from "@/assets/home/retail.jpg.asset.json";
import { RateDisplayToggle } from "./RateDisplayToggle";

export function MarketHomepage({ data }: { data: HomepageData }) {
  const [category, setCategory] = useState<"residential" | "commercial">("residential");
  const navigate = useNavigate();
  const { shortName } = data.chrome;
  const [price, setPrice] = useState(""),
    [beds, setBeds] = useState(""),
    [baths, setBaths] = useState(""),
    [type, setType] = useState(""),
    [size, setSize] = useState(""),
    [rate, setRate] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = (v: string) => (v ? Number(v) : undefined);
    void navigate({
      to: "/search",
      search:
        category === "commercial"
          ? { category, type: type || undefined, minSqft: n(size), rate: rate || undefined }
          : { category, maxPrice: n(price), beds: n(beds), baths: n(baths) },
    });
  };
  const changeCategory = (v: "residential" | "commercial") => {
    setCategory(v);
    setPrice("");
  };
  const selectClass =
    "mt-1 w-full min-w-0 rounded border border-input bg-background px-2 py-2 text-xs font-medium text-foreground focus:outline-hidden focus:ring-2 focus:ring-ring";
  const listingsFor = (cat: string) => data.listings.filter((l) => l.category === cat);
  return (
    <div className="bg-background font-sans text-foreground">
      <SiteHeader chrome={data.chrome} />
      <main>
        <section className="relative isolate overflow-hidden">
          <img
            src={hero.url}
            alt="Illustrative Florida coastline at golden hour"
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
              <em className="font-normal">{shortName}</em>
            </h1>
            <p className="mt-5 max-w-sm text-sm font-medium leading-relaxed text-marine">
              Residential and commercial rentals in
              <br className="hidden sm:block" /> {shortName} and the surrounding coast.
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
                        {COMMERCIAL_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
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
              { icon: MapPin, text: `Prime ${shortName} Locations` },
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
                <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
                  <h2 className="font-display text-2xl font-bold sm:text-3xl">
                    Featured {cat === "residential" ? "Residential Rentals" : "Commercial Leases"}
                  </h2>
                  {cat === "commercial" && <RateDisplayToggle />}
                  <Button variant="link" size="sm" asChild className="px-0">
                    <Link to="/search" search={{ category: cat }}>
                      View All {cat === "residential" ? "Residential" : "Commercial"}
                      <ArrowRight />
                    </Link>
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
                    No {cat} listings are available right now.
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
                Explore {shortName} Neighborhoods
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                Discover the unique character, lifestyle and coastal charm of {shortName}’s
                communities.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(NEIGHBORHOODS[data.chrome.slug] ?? []).map((name, i) => ({
                name,
                image: [hero, townhome, river, retail][i % 4] ?? hero,
              })).map((n) => (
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
      <SiteFooter chrome={data.chrome} />
    </div>
  );
}
