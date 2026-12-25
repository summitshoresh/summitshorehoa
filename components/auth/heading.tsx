export function AuthHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="text-center">
      <h1 className="text-3xl font-black">{title}</h1>
      {children && <p className="mt-2 text-muted-foreground">{children}</p>}
    </div>
  );
}
