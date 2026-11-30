/** Title + one-line description at the top of each page. */
export function ViewHeader({ title, description }: { title: string; description: string }) {
  return (
    <header className="mb-[18px]">
      <h1 className="text-2xl">{title}</h1>
      <p className="mt-1 max-w-[62ch] text-muted">{description}</p>
    </header>
  );
}

/** Placeholder body for pages that later steps will build. */
export function ComingInStep({ step, what }: { step: number; what: string }) {
  return (
    <div className="rounded-[14px] border border-line bg-surface px-[18px] py-12 text-center text-muted">
      {what} arrives in step {step}.
    </div>
  );
}
