import { createFileRoute, Link, ClientOnly } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { BedDouble, Bath, Square, Building2, MapPin, Heart, Check, ArrowRight, ChevronRight, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getListingDetail } from "@/lib/listings.functions";
import { formatArrangement } from "@/lib/homepage-rules";
import { notify } from "@/lib/notify";
import { inquiryAllowed, pillLabel } from "@/lib/listing-rules";
import { useFavorites, useRecentlyViewed } from "@/hooks/use-saved-listings";
import { SiteHeader, SiteFooter } from "@/components/SiteChrome";
import { PropertyCard } from "@/components/PropertyCard";
import { ListingGallery } from "@/components/ListingGallery";
import { RateDisplayToggle } from "@/components/RateDisplayToggle";
import { useRateDisplay } from "@/hooks/use-rate-display";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

const ListingMap = lazy(() => import("@/components/ListingMap"));

export const Route = createFileRoute("/l/$slug")({
  loader: ({ params }) => getListingDetail({ data: { slug: params.slug } }),
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Listing not found" }, { name: "robots", content: "noindex" }] };
    const l = loaderData.listing;
    const title = `${l.title} — ${l.street_address}, ${l.city} | ${loaderData.chrome.displayName}`;
    const description = `${l.category === "commercial" ? "Commercial lease" : "Residential rental"} at ${l.street_address}${l.unit ? `, ${l.unit}` : ""}, ${l.city}, ${l.state} ${l.postal_code}.`;
    const url = `https://${loaderData.chrome.hostname}/l/${l.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary" },
        ...(l.photos?.[0]?.url ? [{ property: "og:image", content: l.photos[0].url }, { name: "twitter:image", content: l.photos[0].url }] : []),
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: ListingPage,
  errorComponent: ({ error }) => <p className="p-8">Error: {error instanceof Error ? error.message : "unknown"}</p>,
  notFoundComponent: () => (
    <div className="mx-auto max-w-md p-10 text-center">
      <h1 className="font-display text-2xl font-bold">Listing not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">This listing isn't available on this site.</p>
      <Button asChild className="mt-5"><Link to="/search">Browse listings</Link></Button>
    </div>
  ),
});

const STATUS_LABEL: Record<string, string> = { active: "For Lease", pending: "Pending", leased: "Leased", expired: "Expired" };

function ListingPage() {
  const { chrome, listing: l, children, parent, viewerMode, publiclyVisible } = Route.useLoaderData();
  const { isAdminMode, openEditor } = useAdmin();
  const { isFavorite, toggle } = useFavorites();
  const { record } = useRecentlyViewed();
  const { period } = useRateDisplay();
  const saved = isFavorite(l.slug);
  useEffect(() => {
    if (l.status === "active") record(l.slug);
  }, [l.slug, l.status, record]);
  const categoryLabel = l.category === "commercial" ? "Commercial" : "Residential";
  const address = `${l.street_address}${l.unit ? `, ${l.unit}` : ""}, ${l.city}, ${l.state} ${l.postal_code}`;

  return (
    <div className="bg-background font-sans text-foreground">
      <SiteHeader chrome={chrome} />
      <main className="mx-auto max-w-7xl px-5 py-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <Link to="/" className="hover:text-primary">Home</Link>
          <ChevronRight className="size-3" />
          <Link to="/search" search={{ category: l.category }} className="hover:text-primary">{categoryLabel}</Link>
          {parent && (
            <>
              <ChevronRight className="size-3" />
              <Link to="/l/$slug" params={{ slug: parent.slug }} className="hover:text-primary">{parent.title}</Link>
            </>
          )}
          <ChevronRight className="size-3" />
          <span className="text-foreground">{l.title}</span>
        </nav>

        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap gap-2">
              <span className={`rounded px-2 py-1 text-[10px] font-bold uppercase text-primary-foreground ${l.category === "commercial" ? "bg-marine" : "bg-primary"}`}>{categoryLabel}</span>
              <span className={`rounded px-2 py-1 text-[10px] font-bold uppercase ${l.status === "active" ? "bg-secondary text-foreground" : "bg-muted text-muted-foreground"}`}>{STATUS_LABEL[l.status] ?? l.status}</span>
              {l.is_mixed_use && <span className="rounded bg-secondary px-2 py-1 text-[10px] font-bold uppercase">Mixed-use</span>}
              {!l.is_claimed && <span className="rounded border border-border px-2 py-1 text-[10px] font-bold uppercase text-muted-foreground">Unclaimed Inventory</span>}
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold leading-tight sm:text-4xl">{l.title}</h1>
            <p className="mt-2 flex items-start gap-1 text-sm text-muted-foreground"><MapPin className="mt-0.5 size-4 shrink-0" />{address}</p>
          </div>
          <div className="row-start-1 flex flex-wrap gap-2 sm:col-start-2 sm:justify-end">
            {isAdminMode && <Button size="sm" onClick={() => openEditor(l.slug)}><Pencil />Edit Listing</Button>}
            <Button variant="outline" size="sm" aria-pressed={saved} onClick={() => toggle(l.slug)}>
              <Heart className={saved ? "fill-primary text-primary" : ""} />
              {saved ? "Saved" : "Save"}
            </Button>
          </div>
        </div>

        {viewerMode === "admin" && !publiclyVisible && (
          <p role="status" className="mt-4 rounded-md border border-primary bg-secondary px-4 py-3 text-sm">
            Admin preview: this {l.status} listing is hidden from visitors.
          </p>
        )}

        {l.status !== "active" && (
          <p role="status" className="mt-4 rounded-md border border-border bg-secondary px-4 py-3 text-sm">
            This listing is {STATUS_LABEL[l.status]?.toLowerCase() ?? l.status} and is no longer accepting inquiries. It remains here for reference.
          </p>
        )}

        <ListingGallery photos={l.photos ?? []} title={l.title} />
        {l.is_test_inventory && <p className="mt-2 text-[10px] text-muted-foreground">Fictional test inventory</p>}

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <Tabs defaultValue="overview">
              <TabsList className="w-full justify-start overflow-x-auto">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="amenities">Amenities</TabsTrigger>
                <TabsTrigger value="location">Location</TabsTrigger>
                <TabsTrigger value="policies">Policies</TabsTrigger>
              </TabsList>
              <TabsContent value="overview" className="pt-4">
                <h2 className="font-display text-xl font-bold">Property Description</h2>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{l.description ?? "No description has been provided for this listing yet."}</p>
                <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                  {l.category === "residential" ? (
                    <>
                      <Spec icon={BedDouble} label="Beds" value={l.bedrooms ?? "—"} />
                      <Spec icon={Bath} label="Baths" value={l.bathrooms ?? "—"} />
                    </>
                  ) : (
                    <Spec icon={Building2} label="Type" value={l.property_type?.replaceAll("_", " ") ?? "—"} />
                  )}
                  <Spec icon={Square} label="Sq Ft" value={l.square_feet?.toLocaleString() ?? "—"} />
                </dl>
              </TabsContent>
              <TabsContent value="amenities" className="pt-4">
                <h2 className="font-display text-xl font-bold">Amenities</h2>
                {l.amenities.length ? (
                  <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                    {l.amenities.map((a) => <li key={a} className="flex items-center gap-2"><Check className="size-4 text-primary" />{a}</li>)}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">No amenities have been listed yet.</p>
                )}
              </TabsContent>
              <TabsContent value="location" className="pt-4">
                <h2 className="font-display text-xl font-bold">Location</h2>
                <p className="mt-2 text-sm text-muted-foreground">{address}</p>
                {l.lat !== null && l.lng !== null && (
                  <div className="mt-3 h-72 overflow-hidden rounded-md border border-border">
                    <MiniMap id={l.id} slug={l.slug} lat={l.lat} lng={l.lng} label={pillLabel(l, period)} title={l.title} />
                  </div>
                )}
              </TabsContent>
              <TabsContent value="policies" className="pt-4">
                <h2 className="font-display text-xl font-bold">Lease Terms & Policies</h2>
                <ul className="mt-3 space-y-3 text-sm">
                  {l.listing_arrangements.map((a, i) => (
                    <li key={`${a.arrangement_type}-${i}`} className="rounded-md border border-border p-3">
                      <p className="font-semibold capitalize">{a.arrangement_type.replaceAll("_", " ")}</p>
                      <p className="text-muted-foreground">Advertised rate: {formatArrangement(a)}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {a.min_term_months ? `Minimum term ${a.min_term_months} months. ` : ""}
                        {a.max_term_months ? `Maximum term ${a.max_term_months} months. ` : ""}
                        {a.security_deposit ? `Security deposit $${a.security_deposit.toLocaleString()}. ` : ""}
                        {a.available_from ? `Available from ${a.available_from}.` : ""}
                      </p>
                    </li>
                  ))}
                  {!l.listing_arrangements.length && <li className="text-muted-foreground">No lease terms are currently published.</li>}
                </ul>
              </TabsContent>
            </Tabs>

            {children.length > 0 && (
              <section className="mt-10">
                <h2 className="font-display text-xl font-bold">{l.node_type === "complex" ? "Buildings & Spaces" : "Available Spaces"}</h2>
                <div className="mt-4 grid gap-5 sm:grid-cols-2">
                  {children.map((c) => <PropertyCard key={c.id} listing={c} />)}
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-5 lg:sticky lg:top-5 lg:self-start">
            <div className="rounded-md border border-border bg-card p-5 shadow-property">
              {l.category === "commercial" && <div className="mb-4"><RateDisplayToggle /></div>}
              {l.listing_arrangements.map((a, i) => (
                <p key={`${a.arrangement_type}-${i}`} className={i === 0 ? "text-2xl font-bold" : "mt-1 text-sm font-semibold text-muted-foreground"}>
                  {formatArrangement(a, l.category === "commercial" ? period : undefined)}
                  <span className="ml-2 text-xs font-normal capitalize text-muted-foreground">{a.arrangement_type.replaceAll("_", " ")}</span>
                </p>
              ))}
              <div className="mt-4 border-t border-border pt-4">
                <ContactPanel listingId={l.id} status={l.status} isClaimed={l.is_claimed} />
              </div>
            </div>
            {l.lat !== null && l.lng !== null && (
              <div className="overflow-hidden rounded-md border border-border bg-card">
                <div className="h-44"><MiniMap id={l.id} slug={l.slug} lat={l.lat} lng={l.lng} label={pillLabel(l, period)} title={l.title} /></div>
                <div className="flex items-center justify-between p-3 text-xs">
                  <span className="font-semibold">{l.city}, {l.state}</span>
                  <Link to="/search" search={{ category: l.category }} className="flex items-center gap-1 font-semibold text-primary">View on Map <ArrowRight className="size-3" /></Link>
                </div>
              </div>
            )}
          </aside>
        </div>
      </main>
      <SiteFooter chrome={chrome} />
    </div>
  );
}

function Spec({ icon: Icon, label, value }: { icon: typeof Square; label: string; value: string | number }) {
  return (
    <div className="rounded-md border border-border p-3">
      <dt className="flex items-center gap-1 text-[10px] font-bold uppercase text-muted-foreground"><Icon className="size-3.5" />{label}</dt>
      <dd className="mt-1 font-semibold capitalize">{value}</dd>
    </div>
  );
}

function MiniMap(p: { id: string; slug: string; lat: number; lng: number; label: string; title: string }) {
  return (
    <ClientOnly fallback={<div className="h-full w-full bg-secondary" />}>
      <Suspense fallback={<div className="h-full w-full bg-secondary" />}>
        <ListingMap pins={[p]} zoom={14} interactive={false} />
      </Suspense>
    </ClientOnly>
  );
}

function ContactPanel({ listingId, status, isClaimed }: { listingId: string; status: string; isClaimed: boolean }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [fieldError, setFieldError] = useState("");
  const inFlight = useRef(false);
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(Boolean(session)));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!isClaimed)
    return (
      <div>
        <p className="text-sm font-semibold">Unclaimed Inventory</p>
        <p className="mt-1 text-xs text-muted-foreground">This listing has not been claimed by its owner or manager, so inquiries are not available yet.</p>
        <Button variant="outline" className="mt-3 w-full" disabled title="Claims will be available in a later development phase">Claim This Listing</Button>
      </div>
    );
  if (!inquiryAllowed({ status, is_claimed: isClaimed }))
    return <p className="text-sm text-muted-foreground">This listing is not accepting inquiries.</p>;
  if (signedIn === null) return <div className="h-10" aria-hidden />;
  if (!signedIn)
    return (
      <div>
        <Button asChild className="w-full"><Link to="/account">Sign In to Contact Landlord</Link></Button>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">A free account is required to send an inquiry.</p>
      </div>
    );
  if (state === "sent") return <p role="status" className="text-sm font-semibold text-primary">Your inquiry was sent.</p>;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (inFlight.current || state === "sending") return;
    if (!message.trim()) { setFieldError("Please enter a message before sending."); return; }
    inFlight.current = true;
    setFieldError("");
    setState("sending");
    const { error: err } = await supabase.from("listing_inquiries").insert({ listing_id: listingId, message: message.trim().slice(0, 2000) });
    inFlight.current = false;
    if (err) {
      setState("idle");
      notify.error("Your inquiry couldn't be sent.", { description: "Make sure you're signed in on this site and have joined this market." });
    } else {
      setState("sent");
      notify.success("Your inquiry was sent.");
    }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-2">
      <label htmlFor="inquiry" className="text-sm font-semibold">Contact Landlord</label>
      <Textarea id="inquiry" required maxLength={2000} rows={4} value={message} aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? "inquiry-error" : undefined}
        onChange={(e) => { setMessage(e.target.value); if (fieldError) setFieldError(""); }} placeholder="Ask about availability, terms or a tour." />
      {fieldError && <p id="inquiry-error" role="alert" className="text-xs text-destructive">{fieldError}</p>}
      <Button type="submit" className="w-full" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Contact Landlord"}</Button>
    </form>
  );
}
