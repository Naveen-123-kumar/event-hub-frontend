export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  // Screens under /customer wrap themselves in CustomerShell (same pattern as AdminShell).
  return <>{children}</>;
}
