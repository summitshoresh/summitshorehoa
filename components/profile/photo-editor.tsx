"use client";

import { Camera, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { deletePhoto, savePhoto } from "@/app/(portal)/profile/actions";
import { FormMessage } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { clampOffset, cropSquare, MAX_ZOOM, PHOTO_SIZE, type Point, scaleFor } from "@/lib/images/crop";
import type { FormState } from "@/lib/form-state";

const FRAME = 272;
const MAX_ORIGINAL = 30 * 1024 * 1024;

/** Draws the chosen square at no more than 512 px. Location and camera details are not copied. */
async function render(image: HTMLImageElement, offset: Point, zoom: number) {
  const { x, y, side } = cropSquare(offset, { width: image.naturalWidth, height: image.naturalHeight }, FRAME, zoom);
  const size = Math.min(PHOTO_SIZE, Math.max(1, Math.round(side)));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "white"; // JPEG has no transparency.
  context.fillRect(0, 0, size, size);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, x, y, side, side, 0, 0, size, size);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
}

export function PhotoEditor({ hasPhoto }: { hasPhoto: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [state, setState] = useState<FormState>({});
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  async function choose(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_ORIGINAL) return setState({ error: "Choose a photo smaller than 30 MB." });
    const loaded = new Image();
    loaded.src = URL.createObjectURL(file);
    try {
      await loaded.decode();
      setState({});
      setImage(loaded);
    } catch {
      URL.revokeObjectURL(loaded.src);
      setState({ error: "This file could not be opened as a photo. Use a JPEG, PNG or WebP image." });
    }
  }
  function close() {
    if (image) URL.revokeObjectURL(image.src);
    setImage(null);
  }
  const remove = () => startTransition(async () => {
    setState(await deletePhoto().catch(() => ({ error: "Your photo could not be deleted. Please try again." })));
    setConfirming(false);
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => input.current?.click()}><Camera /> {hasPhoto ? "Change photo" : "Add photo"}</Button>
        {hasPhoto && (
          <Dialog open={confirming} onOpenChange={setConfirming}>
            <DialogTrigger asChild><Button type="button" variant="outline"><Trash2 /> Delete photo</Button></DialogTrigger>
            <DialogContent className="bg-card">
              <DialogHeader><DialogTitle>Delete your photo?</DialogTitle><DialogDescription>It is erased, and members will see your initials instead.</DialogDescription></DialogHeader>
              <div className="flex gap-2">
                <Button variant="destructive" disabled={pending} onClick={remove}>{pending ? "Please wait…" : "Delete photo"}</Button>
                <DialogClose asChild><Button variant="outline" disabled={pending}>Keep it</Button></DialogClose>
              </div>
            </DialogContent>
          </Dialog>
        )}
        <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="Profile photo" onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} />
      </div>
      <FormMessage state={state} />
      <Dialog open={image !== null} onOpenChange={(open) => { if (!open) close(); }}>
        <DialogContent onInteractOutside={(event) => event.preventDefault()} className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-md">
          {image && <Cropper image={image} onSaved={(result) => { setState(result); close(); }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Cropper({ image, onSaved }: { image: HTMLImageElement; onSaved: (state: FormState) => void }) {
  const size = { width: image.naturalWidth, height: image.naturalHeight };
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Point>(null);
  const scale = scaleFor(size, FRAME, zoom);

  // Drawn on a canvas, so the preview and the saved photo come from the same calculation.
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const { x, y, side } = cropSquare(offset, { width: image.naturalWidth, height: image.naturalHeight }, FRAME, zoom);
    context.clearRect(0, 0, FRAME * 2, FRAME * 2);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, x, y, side, side, 0, 0, FRAME * 2, FRAME * 2);
  }, [image, offset, zoom]);

  const move = (x: number, y: number) => setOffset((current) => clampOffset({ x: current.x + x, y: current.y + y }, size, FRAME, zoom));
  function changeZoom(next: number) {
    const value = Math.min(MAX_ZOOM, Math.max(1, next));
    // Keeps whatever is in the middle in the middle.
    setOffset(clampOffset({ x: (offset.x / zoom) * value, y: (offset.y / zoom) * value }, size, FRAME, value));
    setZoom(value);
  }
  function onKeyDown(event: React.KeyboardEvent) {
    const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
    if (!step) return;
    event.preventDefault();
    move(step[0], step[1]);
  }
  const save = () => startTransition(async () => {
    try {
      const blob = await render(image, offset, zoom);
      if (!blob) return setError("This photo could not be prepared. Please choose another one.");
      const form = new FormData();
      form.set("photo", new File([blob], "photo.jpg", { type: "image/jpeg" }));
      const result = await savePhoto(form);
      if (result.error) setError(result.error); else onSaved(result);
    } catch {
      setError("Your photo could not be saved. Please try again.");
    }
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-left font-heading text-2xl">Crop your photo</DialogTitle>
        <DialogDescription className="text-left">Drag to position it, and use the slider to zoom.</DialogDescription>
      </DialogHeader>
      <div role="group" tabIndex={0} aria-label="Photo position. Use the arrow keys to move it." onKeyDown={onKeyDown}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, y: event.clientY }; }}
        onPointerMove={(event) => { if (!drag.current) return; move(event.clientX - drag.current.x, event.clientY - drag.current.y); drag.current = { x: event.clientX, y: event.clientY }; }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        style={{ width: FRAME, height: FRAME }} data-scale={scale.toFixed(3)}
        className="relative mx-auto cursor-grab touch-none overflow-hidden rounded-lg outline-none select-none focus-visible:ring-3 focus-visible:ring-ring active:cursor-grabbing">
        <canvas ref={canvas} width={FRAME * 2} height={FRAME * 2} className="size-full" />
        {/* The shadow darkens what falls outside the circle. */}
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full border-2 border-white shadow-[0_0_0_200px_rgb(16_35_63/0.6)]" />
      </div>
      <div className="mx-auto flex w-full max-w-72 items-center gap-3 text-muted-foreground">
        <ZoomOut className="size-4 shrink-0" aria-hidden />
        <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom} onChange={(event) => changeZoom(Number(event.target.value))} aria-label="Zoom" className="h-8 w-full accent-primary" />
        <ZoomIn className="size-4 shrink-0" aria-hidden />
      </div>
      {error && <FormMessage state={{ error }} />}
      <div className="flex gap-2 border-t pt-4">
        <Button size="lg" disabled={pending} onClick={save}>{pending ? "Saving…" : "Save photo"}</Button>
        <DialogClose asChild><Button size="lg" variant="outline" disabled={pending}>Cancel</Button></DialogClose>
      </div>
    </>
  );
}
