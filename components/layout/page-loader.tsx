import { RevealWhenLoaded } from "@/components/motion";

/** A house that draws itself. The strokes are styled in globals.css. */
export function PageLoader() {
  return (
    <div role="status" aria-label="Loading" data-loader className="flex min-h-[60dvh] items-center justify-center text-primary">
      <RevealWhenLoaded />
      <div className="house-loader" aria-hidden>
        <div><span className="wall-left" /><span className="wall-right" /></div>
        <div className="rotate-60"><span className="roof-left" /></div>
        <div className="-rotate-60"><span className="roof-right" /></div>
        <div><span className="floor" /></div>
      </div>
    </div>
  );
}
