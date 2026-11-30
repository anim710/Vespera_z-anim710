export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto grid w-full max-w-sm flex-1 content-center gap-6 px-4 py-16">
      {children}
    </main>
  );
}
