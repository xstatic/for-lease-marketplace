import { Images, ImageOff } from "lucide-react";
import type { ListingPhoto } from "@/lib/listing-rules";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";

export function ListingGallery({ photos, title }: { photos: ListingPhoto[]; title: string }) {
  if (!photos.length) return (
    <div aria-label="Listing gallery" className="mt-5 flex aspect-[1.6] items-center justify-center gap-2 rounded-md bg-secondary text-muted-foreground sm:h-[420px] sm:aspect-auto">
      <ImageOff className="size-5" /><p className="text-sm">No listing photos available</p>
    </div>
  );
  const count = Math.min(photos.length, 5);
  const grid = count === 1 ? "sm:grid-cols-1" : count === 2 ? "sm:grid-cols-2" : count === 3 ? "sm:grid-cols-2 sm:grid-rows-2" : "sm:grid-cols-4 sm:grid-rows-2";
  return (
    <Dialog>
      <div aria-label="Listing gallery" className={`relative mt-5 grid gap-2 overflow-hidden rounded-md sm:h-[420px] ${grid}`}>
        {photos.slice(0, 5).map((photo, i) => (
          <img key={photo.url} src={photo.url} alt={photo.caption ?? `${title} — photo ${i + 1}`} fetchPriority={i === 0 ? "high" : "auto"}
            className={`h-full w-full object-cover ${i === 0 ? `aspect-[1.6] sm:aspect-auto ${count >= 3 ? "sm:row-span-2" : ""} ${count >= 4 ? "sm:col-span-2" : ""}` : "hidden sm:block"} ${count === 4 && i === 3 ? "sm:col-span-2" : ""}`} />
        ))}
        <DialogTrigger asChild>
          <Button variant="secondary" size="sm" className="absolute bottom-3 right-3 bg-background/95"><Images />View {photos.length === 1 ? "Photo" : `All ${photos.length} Photos`}</Button>
        </DialogTrigger>
      </div>
      <DialogContent className="max-h-[90dvh] max-w-4xl overflow-y-auto">
        <DialogTitle>Photos — {title}</DialogTitle>
        <div className={`grid gap-3 ${photos.length > 1 ? "sm:grid-cols-2" : ""}`}>
          {photos.map((photo, i) => <img key={photo.url} src={photo.url} alt={photo.caption ?? `${title} — photo ${i + 1}`} loading="lazy" className="w-full rounded object-cover" />)}
        </div>
      </DialogContent>
    </Dialog>
  );
}