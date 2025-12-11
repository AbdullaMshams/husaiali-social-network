'use client';

export default function HomeNavbar({ pageName }: { pageName: string }) {
  return (
    <div className="w-full border-b-4 border-[var(--border)] bg-[var(--foreground)] px-6 py-4 mb-6">
      <h1 className="text-xl font-heading text-[var(--text)]">{pageName}</h1>
    </div>
  );
}
