export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 text-white">
      <section className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 p-8">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">
          SpotiDrive
        </p>
        <h1 className="mt-3 text-3xl font-bold">Backend test starter</h1>
        <p className="mt-4 leading-7 text-slate-300">
          The app is running. Use this page as a starting point for testing
          backend functionality.
        </p>
      </section>
    </main>
  );
}