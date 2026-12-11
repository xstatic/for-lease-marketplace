import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBlocker, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { getListingForEdit, saveListingAdmin } from "@/lib/admin-listings.functions";
import {
  ARRANGEMENT_TYPES, BILLING_PERIODS, EDITOR_SECTIONS, optionLabel, PRICE_BASES, fieldVisible, saveListingSchema, type EditorField, type SaveListingInput,
} from "@/lib/listing-editor-rules";
import { notify } from "@/lib/notify";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../ui/alert-dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../ui/accordion";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Badge } from "../ui/badge";

type Draft = Omit<SaveListingInput, "listingId" | "expectedUpdatedAt">;
type Listing = Draft["listing"];
type Arrangement = Draft["arrangements"][number];

const emptyArrangement = (): Arrangement => ({
  arrangement_type: "annual", price_amount: 0, price_basis: "total", billing_period: "month", lease_structure: null,
  security_deposit: null, min_term_months: null, max_term_months: null, available_from: null, is_active: true, terms: {},
});
const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));
const SECTION_IDS = [...EDITOR_SECTIONS.map((s) => s.id), "arrangements", "media"];
const SECTION_TITLES: Record<string, string> = { ...Object.fromEntries(EDITOR_SECTIONS.map((s) => [s.id, s.title])), arrangements: "Rental Arrangements", media: "Photos & Media" };
const triggerClass = "text-base font-semibold";
const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

/** One reusable listing editor (regional contextual editing now, FLM dashboard later). */
export function ListingEditorModal({ slug, onClose }: { slug: string; onClose: () => void }) {
  const load = useServerFn(getListingForEdit);
  const save = useServerFn(saveListingAdmin);
  const router = useRouter();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["listing-edit", slug], queryFn: () => load({ data: { slug } }), retry: false, gcTime: 0 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openSection, setOpenSection] = useState<string>(SECTION_IDS[0] ?? "basics");

  const initial = useMemo<Draft | null>(() => (query.data ? { listing: query.data.listing, arrangements: query.data.arrangements, media: query.data.media } : null), [query.data]);
  useEffect(() => { if (initial) setDraft(structuredClone(initial)); }, [initial]);
  const dirty = Boolean(draft && initial && JSON.stringify(draft) !== JSON.stringify(initial));

  const blocker = useBlocker({ shouldBlockFn: () => dirty, enableBeforeUnload: () => dirty, withResolver: true });

  const mutation = useMutation({
    mutationFn: async (d: Draft) => {
      const input = { listingId: query.data!.id, expectedUpdatedAt: query.data!.updatedAt, ...d };
      const parsed = saveListingSchema.safeParse(input);
      if (!parsed.success) return { ok: false as const, message: parsed.error.issues[0]?.message ?? "Check the highlighted values." };
      return save({ data: input });
    },
    onSuccess: async (res) => {
      if (!res.ok) { setError(res.message); notify.error(res.message); return; }
      notify.success("Listing saved.");
      await queryClient.invalidateQueries();
      await router.invalidate();
      onClose();
    },
    onError: () => { const m = "The listing could not be saved. Nothing was changed."; setError(m); notify.error(m); },
  });

  const requestClose = () => (dirty ? setConfirmDiscard(true) : onClose());
  const setListing = (patch: Partial<Listing>) => setDraft((d) => (d ? { ...d, listing: { ...d.listing, ...patch } } : d));
  const setArr = (i: number, patch: Partial<Arrangement>) =>
    setDraft((d) => (d ? { ...d, arrangements: d.arrangements.map((a, j) => (j === i ? { ...a, ...patch } : a)) } : d));
  const move = <T,>(list: T[], i: number, dir: -1 | 1) => { const n = [...list]; const t = n[i + dir]; if (t === undefined) return list; n[i + dir] = n[i]!; n[i] = t; return n; };

  const l = draft?.listing;
  const address = l ? `${l.street_address}${l.unit ? `, ${l.unit}` : ""}, ${l.city}, ${l.state} ${l.postal_code}` : "";

  const renderField = (f: EditorField) => {
    if (!l || !fieldVisible(f, l.category)) return null;
    const id = `edit-${f.key}`;
    const raw = l[f.key];
    if (f.kind === "checkbox") return (
      <label key={f.key} className="flex items-center gap-2 text-sm">
        <input id={id} type="checkbox" checked={Boolean(raw)} onChange={(e) => setListing({ [f.key]: e.target.checked } as Partial<Listing>)} />
        {f.label}
      </label>
    );
    const common = { id, "aria-label": f.label };
    let control;
    if (f.kind === "select") control = (
      <select {...common} className={selectClass} value={String(raw ?? "")} onChange={(e) => setListing({ [f.key]: e.target.value } as Partial<Listing>)}>
        {f.options?.map((o) => <option key={o} value={o}>{optionLabel(o)}</option>)}
      </select>
    );
    else if (f.kind === "textarea") control = <Textarea {...common} rows={5} value={String(raw ?? "")} onChange={(e) => setListing({ [f.key]: e.target.value || null } as Partial<Listing>)} />;
    else if (f.kind === "number") control = (
      <Input {...common} type="number" step="any" value={raw === null || raw === undefined ? "" : String(raw)}
        onChange={(e) => setListing({ [f.key]: f.key === "lat" || f.key === "lng" ? Number(e.target.value) : numOrNull(e.target.value) } as Partial<Listing>)} />
    );
    else if (f.kind === "datetime") control = (
      <Input {...common} type="date" value={typeof raw === "string" ? raw.slice(0, 10) : ""}
        onChange={(e) => setListing({ expires_at: e.target.value ? new Date(`${e.target.value}T23:59:59Z`).toISOString() : null })} />
    );
    else control = (
      <Input {...common} value={String(raw ?? "")}
        onChange={(e) => setListing({ [f.key]: ["unit", "property_type"].includes(f.key) ? e.target.value || null : e.target.value } as Partial<Listing>)} />
    );
    return (
      <div key={f.key} className={f.kind === "textarea" ? "grid gap-1.5 sm:col-span-2" : "grid gap-1.5"}>
        <Label htmlFor={id}>{f.label}</Label>
        {control}
      </div>
    );
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) requestClose(); }}>
      <DialogContent
        onEscapeKeyDown={(e) => { if (dirty) { e.preventDefault(); setConfirmDiscard(true); } }}
        onInteractOutside={(e) => { if (dirty) { e.preventDefault(); setConfirmDiscard(true); } }}
        className="theme-command inset-0 flex h-dvh max-h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 text-foreground data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 sm:inset-auto sm:left-[50%] sm:top-[50%] sm:h-[90vh] sm:w-[90vw] sm:max-w-[90vw] sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-lg sm:border"
      >
        <header className="border-b border-border px-4 py-3 pr-12 sm:px-6 sm:py-4">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="font-display text-xl">{l?.title || "Edit listing"}</DialogTitle>
            {l && <Badge variant="secondary">{optionLabel(l.status)}</Badge>}
          </div>
          <DialogDescription>{address || "Loading listing…"}</DialogDescription>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {query.isError && <p role="alert" className="text-sm text-destructive">This listing could not be opened for editing.</p>}
          {!draft && !query.isError && <p className="text-sm text-muted-foreground">Loading…</p>}
          {draft && l && (
            <Accordion type="single" collapsible value={openSection} onValueChange={setOpenSection}>
              {EDITOR_SECTIONS.map((s) => (
                <AccordionItem key={s.id} value={s.id}>
                  <AccordionTrigger className={triggerClass}>{s.title}</AccordionTrigger>
                  <AccordionContent>
                    <div className="grid gap-4 px-1 sm:grid-cols-2">{s.fields.map(renderField)}</div>
                    {s.id === "address" && <p className="mt-3 text-xs text-muted-foreground">The listing's web address stays the same when the address is corrected. Locations outside this marketplace are rejected.</p>}
                    {s.id === "basics" && (
                      <div className="mt-4 grid gap-1.5 px-1">
                        <Label htmlFor="edit-amenities">Amenities (one per line)</Label>
                        <Textarea id="edit-amenities" rows={4} value={l.attributes.amenities.join("\n")}
                          onChange={(e) => setListing({ attributes: { amenities: e.target.value.split("\n").map((a) => a.trim()).filter(Boolean) } })} />
                      </div>
                    )}
                    <SectionNav id={s.id} onGo={setOpenSection} />
                  </AccordionContent>
                </AccordionItem>
              ))}
              <AccordionItem value="arrangements">
                <AccordionTrigger className={triggerClass}>Rental Arrangements ({draft.arrangements.length})</AccordionTrigger>
                <AccordionContent>
                  <div className="grid gap-4 px-1">
                    {draft.arrangements.map((a, i) => (
                      <fieldset key={i} className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-4">
                        <legend className="px-1 text-xs font-semibold">Arrangement {i + 1}</legend>
                        <div className="grid gap-1"><Label htmlFor={`arr-type-${i}`}>Type</Label><select id={`arr-type-${i}`} className={selectClass} value={a.arrangement_type} onChange={(e) => setArr(i, { arrangement_type: e.target.value })}>
                            {[...new Set<string>([...ARRANGEMENT_TYPES, a.arrangement_type])].map((t) => <option key={t} value={t}>{optionLabel(t)}</option>)}
                          </select></div>
                        <div className="grid gap-1"><Label htmlFor={`arr-price-${i}`}>Price</Label><Input id={`arr-price-${i}`} type="number" step="any" value={a.price_amount} onChange={(e) => setArr(i, { price_amount: Number(e.target.value) })} /></div>
                        <div className="grid gap-1"><Label htmlFor={`arr-basis-${i}`}>Price basis</Label>
                          <select id={`arr-basis-${i}`} className={selectClass} value={a.price_basis} onChange={(e) => setArr(i, { price_basis: e.target.value as Arrangement["price_basis"] })}>
                            {PRICE_BASES.filter((b) => b === "total" || l.category === "commercial" || a.price_basis === b).map((b) => <option key={b} value={b}>{optionLabel(b)}</option>)}
                          </select></div>
                        <div className="grid gap-1"><Label htmlFor={`arr-period-${i}`}>Billing period</Label>
                          <select id={`arr-period-${i}`} className={selectClass} value={a.billing_period} onChange={(e) => setArr(i, { billing_period: e.target.value as Arrangement["billing_period"] })}>
                            {BILLING_PERIODS.map((p) => <option key={p} value={p}>{optionLabel(p)}</option>)}
                          </select></div>
                        <div className="grid gap-1"><Label htmlFor={`arr-structure-${i}`}>Lease structure</Label><Input id={`arr-structure-${i}`} value={a.lease_structure ?? ""} onChange={(e) => setArr(i, { lease_structure: e.target.value || null })} /></div>
                        <div className="grid gap-1"><Label htmlFor={`arr-deposit-${i}`}>Security deposit</Label><Input id={`arr-deposit-${i}`} type="number" value={a.security_deposit ?? ""} onChange={(e) => setArr(i, { security_deposit: numOrNull(e.target.value) })} /></div>
                        <div className="grid gap-1"><Label htmlFor={`arr-min-${i}`}>Min term (months)</Label><Input id={`arr-min-${i}`} type="number" value={a.min_term_months ?? ""} onChange={(e) => setArr(i, { min_term_months: numOrNull(e.target.value) })} /></div>
                        <div className="grid gap-1"><Label htmlFor={`arr-max-${i}`}>Max term (months)</Label><Input id={`arr-max-${i}`} type="number" value={a.max_term_months ?? ""} onChange={(e) => setArr(i, { max_term_months: numOrNull(e.target.value) })} /></div>
                        <div className="grid gap-1"><Label htmlFor={`arr-from-${i}`}>Available from</Label><Input id={`arr-from-${i}`} type="date" value={a.available_from ?? ""} onChange={(e) => setArr(i, { available_from: e.target.value || null })} /></div>
                        <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={a.is_active} onChange={(e) => setArr(i, { is_active: e.target.checked })} />Shown</label>
                        <div className="flex items-end gap-1 sm:col-span-2 sm:justify-end">
                          <Button type="button" variant="ghost" size="icon" aria-label={`Move arrangement ${i + 1} up`} onClick={() => setDraft({ ...draft, arrangements: move(draft.arrangements, i, -1) })}><ArrowUp /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Move arrangement ${i + 1} down`} onClick={() => setDraft({ ...draft, arrangements: move(draft.arrangements, i, 1) })}><ArrowDown /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Remove arrangement ${i + 1}`} onClick={() => setDraft({ ...draft, arrangements: draft.arrangements.filter((_, j) => j !== i) })}><Trash2 /></Button>
                        </div>
                      </fieldset>
                    ))}
                    <Button type="button" variant="outline" className="justify-self-start" onClick={() => setDraft({ ...draft, arrangements: [...draft.arrangements, emptyArrangement()] })}><Plus />Add arrangement</Button>
                  </div>
                  <SectionNav id="arrangements" onGo={setOpenSection} />
                </AccordionContent>
              </AccordionItem>
              <AccordionItem value="media">
                <AccordionTrigger className={triggerClass}>Photos & Media ({draft.media.length})</AccordionTrigger>
                <AccordionContent>
                  <div className="grid gap-3 px-1">
                    {draft.media.map((m, i) => (
                      <div key={i} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-3 rounded-md border border-border p-2 sm:grid-cols-[4rem_minmax(0,2fr)_minmax(0,1fr)_auto]">
                        <img src={m.storage_path} alt="" className="size-16 rounded object-cover" loading="lazy" />
                        <Input aria-label={`Photo ${i + 1} address`} value={m.storage_path} onChange={(e) => setDraft({ ...draft, media: draft.media.map((x, j) => (j === i ? { ...x, storage_path: e.target.value } : x)) })} />
                        <Input aria-label={`Photo ${i + 1} caption`} placeholder="Caption" value={m.caption ?? ""} onChange={(e) => setDraft({ ...draft, media: draft.media.map((x, j) => (j === i ? { ...x, caption: e.target.value || null } : x)) })} />
                        <div className="col-span-2 flex items-center gap-1 sm:col-span-1">
                          <label className="mr-2 flex items-center gap-1 text-xs"><input type="radio" name="cover" checked={m.is_cover} onChange={() => setDraft({ ...draft, media: draft.media.map((x, j) => ({ ...x, is_cover: j === i })) })} />Cover</label>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Move photo ${i + 1} up`} onClick={() => setDraft({ ...draft, media: move(draft.media, i, -1) })}><ArrowUp /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Move photo ${i + 1} down`} onClick={() => setDraft({ ...draft, media: move(draft.media, i, 1) })}><ArrowDown /></Button>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Remove photo ${i + 1}`} onClick={() => setDraft({ ...draft, media: draft.media.filter((_, j) => j !== i) })}><Trash2 /></Button>
                        </div>
                      </div>
                    ))}
                    <Button type="button" variant="outline" className="justify-self-start" onClick={() => setDraft({ ...draft, media: [...draft.media, { storage_path: "https://", caption: null, is_cover: draft.media.length === 0 }] })}><Plus />Add photo by address</Button>
                  </div>
                  <SectionNav id="media" onGo={setOpenSection} />
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          )}
        </div>
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3 sm:px-6">
          {error && <p role="alert" className="mr-auto text-sm text-destructive">{error}</p>}
          {dirty && !error && <p className="mr-auto text-xs text-muted-foreground">Unsaved changes</p>}
          <Button type="button" variant="outline" onClick={requestClose} disabled={mutation.isPending}>Cancel</Button>
          <Button type="button" disabled={!draft || !dirty || mutation.isPending} onClick={() => { setError(null); if (draft) mutation.mutate(draft); }}>
            {mutation.isPending ? "Saving…" : "Save changes"}
          </Button>
        </footer>
      </DialogContent>
      <AlertDialog open={blocker.status === "blocked"} onOpenChange={(o) => { if (!o && blocker.status === "blocked") blocker.reset(); }}>
        <AlertDialogContent className="theme-command text-foreground">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>Your edits to this listing have not been saved.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { if (blocker.status === "blocked") blocker.reset(); }}>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (blocker.status === "blocked") blocker.proceed(); }}>Discard changes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent className="theme-command text-foreground">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>Your edits to this listing have not been saved.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={onClose}>Discard changes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}

function SectionNav({ id, onGo }: { id: string; onGo: (id: string) => void }) {
  const i = SECTION_IDS.indexOf(id);
  const prev = SECTION_IDS[i - 1], next = SECTION_IDS[i + 1];
  return (
    <div className="mt-5 flex items-center justify-between gap-2 border-t border-border px-1 pt-3">
      {prev ? <Button type="button" variant="ghost" size="sm" onClick={() => onGo(prev)}><ChevronLeft />{SECTION_TITLES[prev]}</Button> : <span />}
      {next && <Button type="button" variant="outline" size="sm" onClick={() => onGo(next)}>{SECTION_TITLES[next]}<ChevronRight /></Button>}
    </div>
  );
}
