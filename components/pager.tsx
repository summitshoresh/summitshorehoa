import Link from "next/link";
import { Button } from "@/components/ui/button";

export function Pager({ page, total, size, href }: { page: number; total: number; size: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages === 1 && page === 1) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{total ? `Page ${page} of ${pages}` : "No results on this page"}</span>
      <span className="flex gap-2">
        {page > 1 && <Button asChild variant="outline"><Link href={href(total ? page - 1 : 1)}>{total ? "Newer" : "First page"}</Link></Button>}
        {page < pages && <Button asChild variant="outline"><Link href={href(page + 1)}>Older</Link></Button>}
      </span>
    </nav>
  );
}
