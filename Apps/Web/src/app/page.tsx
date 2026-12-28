export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 text-white">
      <section className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 p-8">
        <p className="text-sm font-semibold uppercase tracking-widest text-emerald-400">
          Placeholder
        </p>
        <h1 className="mt-3 text-3xl font-bold">The server is running</h1>
        <p className="mt-4 leading-7 text-slate-300">
          There&apos;s nothing to do here. Open the app on your phone and enter
          your invite code. See the{" "}
          <a
            className="underline"
            href="https://gist.github.com/M3LTY0/7b5df9500b9622496a18a6270af87ac7"
          >
            privacy policy
          </a>
          .
        </p>
      </section>
    </main>
  );
}