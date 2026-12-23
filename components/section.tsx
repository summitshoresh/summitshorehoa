export function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-5 border-t py-8 first-of-type:border-t-0 first-of-type:pt-0 md:grid-cols-[1fr_2fr]">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="max-w-xl min-w-0">{children}</div>
    </section>
  );
}

export function Details({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium break-words">{value}</dd></div>
      ))}
    </dl>
  );
}
