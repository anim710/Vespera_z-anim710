export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="relative isolate grid flex-1 place-items-center overflow-hidden px-4 py-16">
      <div aria-hidden className="hero-glow -z-10">
        <span />
        <span />
        <span />
      </div>
      <div className="grid w-full max-w-sm animate-in gap-6 rounded-2xl border bg-card/85 p-8 shadow-xl shadow-primary/5 backdrop-blur-xl duration-500 fade-in slide-in-from-bottom-4">
        {children}
      </div>
    </main>
  );
}
