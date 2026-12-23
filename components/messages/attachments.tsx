"use client";

import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, X, ZoomIn, ZoomOut } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatBytes, isImage } from "@/lib/attachments/rules";
import { cn } from "@/lib/utils";

type Attachment = { id: string; file_name: string; mime_type: string; size_bytes: number };
const downloadHref = (file: Attachment) => `/messages/attachments/${file.id}`;
const viewHref = (file: Attachment) => `${downloadHref(file)}?inline`;

export function Attachments({ files }: { files: Attachment[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const file = index === null ? undefined : files[index];
  if (!files.length) return null;
  return (
    <>
      <ul className="mt-3 flex flex-wrap gap-3">
        {files.map((item, position) => (
          <li key={item.id} className="max-w-full">
            <button type="button" aria-label={`Open ${item.file_name}`} onClick={() => setIndex(position)}
              className="block max-w-full cursor-pointer overflow-hidden rounded-md border bg-card text-left text-sm text-foreground outline-none hover:border-ring focus-visible:ring-2 focus-visible:ring-ring">
              {isImage(item.mime_type) && (
                // eslint-disable-next-line @next/next/no-img-element -- private, short-lived URL that must not be cached by the optimizer
                <img src={viewHref(item)} alt="" loading="lazy" className="h-40 w-60 max-w-full object-cover" />
              )}
              <span className="flex items-center gap-2 px-3 py-2">
                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="max-w-48 truncate">{item.file_name}</span>
                <span className="shrink-0 text-muted-foreground">{formatBytes(item.size_bytes)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={Boolean(file)} onOpenChange={(open) => { if (!open) setIndex(null); }}>
        <DialogContent showCloseButton={false} className="top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-[#0a1424] p-0 text-white sm:max-w-none">
          {file && index !== null && (
            <Viewer key={file.id} file={file} position={files.length > 1 ? `${index + 1} of ${files.length}` : undefined}
              go={files.length > 1 ? (step) => setIndex((index + step + files.length) % files.length) : undefined} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

const MAX_ZOOM = 6;
const onDark = "text-white hover:bg-white/15 hover:text-white focus-visible:ring-white/70 disabled:opacity-40";
type Point = { x: number; y: number };

function Viewer({ file, position, go }: { file: Attachment; position?: string; go?: (step: 1 | -1) => void }) {
  const image = isImage(file.mime_type);
  const stage = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  /** Moves and zooms, without letting the picture leave the screen. */
  function change(update: (current: typeof view) => typeof view) {
    setView((current) => {
      const next = update(current);
      const zoom = Math.min(MAX_ZOOM, Math.max(1, next.zoom));
      const limit = (value: number, size = 0, space = 0) => {
        const max = Math.max(0, (size * zoom - space) / 2);
        return Math.min(max, Math.max(-max, value));
      };
      return {
        zoom,
        x: limit(next.x, picture.current?.clientWidth, stage.current?.clientWidth),
        y: limit(next.y, picture.current?.clientHeight, stage.current?.clientHeight),
      };
    });
  }
  const zoomBy = (factor: number) => change(({ zoom, x, y }) => {
    const next = Math.min(MAX_ZOOM, Math.max(1, zoom * factor));
    return { zoom: next, x: (x / zoom) * next, y: (y / zoom) * next };
  });

  function onPointerMove(event: React.PointerEvent) {
    const before = pointers.current.get(event.pointerId);
    if (!before) return;
    const now = { x: event.clientX, y: event.clientY };
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, now);
    if (other) {
      const distance = (point: Point) => Math.hypot(point.x - other.x, point.y - other.y);
      zoomBy(distance(now) / Math.max(1, distance(before)));
    } else change((current) => ({ ...current, x: current.x + now.x - before.x, y: current.y + now.y - before.y }));
  }
  const release = (event: React.PointerEvent) => pointers.current.delete(event.pointerId);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowLeft") go?.(-1);
    else if (event.key === "ArrowRight") go?.(1);
    else if (image && (event.key === "+" || event.key === "=")) zoomBy(1.5);
    else if (image && event.key === "-") zoomBy(1 / 1.5);
    else return;
    event.preventDefault();
  }

  return (
    <div onKeyDown={onKeyDown} className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 px-3 py-2.5 sm:px-5">
        <div className="mr-auto min-w-0 pr-3">
          <DialogTitle className="truncate text-sm font-semibold sm:text-base">{file.file_name}</DialogTitle>
          <DialogDescription className="text-xs text-white/70">{[formatBytes(file.size_bytes), position].filter(Boolean).join(", ")}</DialogDescription>
        </div>
        {image && (
          <>
            <Button variant="ghost" size="icon-lg" className={onDark} aria-label="Zoom out" title="Zoom out" disabled={view.zoom <= 1} onClick={() => zoomBy(1 / 1.5)}><ZoomOut /></Button>
            <Button variant="ghost" className={cn(onDark, "hidden w-16 tabular-nums sm:inline-flex")} aria-label={`Zoom ${Math.round(view.zoom * 100)}%. Reset`} title="Fit to screen" onClick={() => setView({ zoom: 1, x: 0, y: 0 })}>{Math.round(view.zoom * 100)}%</Button>
            <Button variant="ghost" size="icon-lg" className={onDark} aria-label="Zoom in" title="Zoom in" disabled={view.zoom >= MAX_ZOOM} onClick={() => zoomBy(1.5)}><ZoomIn /></Button>
          </>
        )}
        <Button asChild variant="ghost" size="icon-lg" className={onDark}><a href={downloadHref(file)} aria-label="Download" title="Download"><Download /></a></Button>
        <DialogClose asChild><Button variant="ghost" size="icon-lg" className={onDark} aria-label="Close" title="Close"><X /></Button></DialogClose>
      </div>

      <div className="relative min-h-0 flex-1">
        {image && status !== "failed" ? (
          <div ref={stage} className={cn("absolute inset-0 flex touch-none items-center justify-center overflow-hidden select-none", view.zoom > 1 && "cursor-grab active:cursor-grabbing")}
            onWheel={(event) => zoomBy(Math.exp(-event.deltaY / 500))}
            onDoubleClick={() => (view.zoom > 1 ? setView({ zoom: 1, x: 0, y: 0 }) : zoomBy(2.5))}
            onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY }); }}
            onPointerMove={onPointerMove} onPointerUp={release} onPointerCancel={release}>
            {status === "loading" && <p role="status" className="absolute text-sm text-white/70">Loading…</p>}
            {/* eslint-disable-next-line @next/next/no-img-element -- private, short-lived URL that must not be cached by the optimizer */}
            <img ref={picture} src={viewHref(file)} alt={file.file_name} draggable={false} onLoad={() => setStatus("ready")} onError={() => setStatus("failed")}
              className="max-h-full max-w-full object-contain" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }} />
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 p-6 text-center">
            <FileText className="size-14 text-white/60" strokeWidth={1.25} aria-hidden />
            <p className="max-w-sm text-white/80">
              {image ? "This picture could not be shown. You can still download it." : file.mime_type === "application/pdf" ? "Open this PDF in a new tab to read it, or download a copy." : "This type of file cannot be previewed here. Download it to open it."}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {file.mime_type === "application/pdf" && <Button asChild size="lg" variant="secondary"><a href={viewHref(file)} target="_blank" rel="noreferrer"><ExternalLink /> Open PDF</a></Button>}
              <Button asChild size="lg" variant={file.mime_type === "application/pdf" ? "ghost" : "secondary"} className={file.mime_type === "application/pdf" ? onDark : undefined}><a href={downloadHref(file)}><Download /> Download</a></Button>
            </div>
          </div>
        )}
        {go && (
          <>
            <Button variant="ghost" size="icon-lg" aria-label="Previous file" onClick={() => go(-1)} className={cn(onDark, "absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-black/40")}><ChevronLeft className="size-6" /></Button>
            <Button variant="ghost" size="icon-lg" aria-label="Next file" onClick={() => go(1)} className={cn(onDark, "absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-black/40")}><ChevronRight className="size-6" /></Button>
          </>
        )}
      </div>
    </div>
  );
}
