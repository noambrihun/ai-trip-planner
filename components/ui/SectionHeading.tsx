export function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="max-w-2xl text-start">
      <p className="text-sm font-semibold text-sky-deep">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold leading-snug text-navy sm:text-4xl">
        {title}
      </h2>
      <p className="mt-4 text-lg leading-8 text-muted">{description}</p>
    </div>
  );
}
