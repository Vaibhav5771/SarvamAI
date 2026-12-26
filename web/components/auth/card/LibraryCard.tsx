import { cn } from "@/lib/utils";

import { initials, languageOf, type CardFace } from "./cardFace";

const DATE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** A line of the card: what has been filled in, or a rule waiting for it. */
function Line({ label, value, className, lang }: { label: string; value?: string; className?: string; lang?: string }) {
  return (
    <div className="min-w-0">
      <p className="card-label">{label}</p>
      {value ? (
        <p lang={lang} className={cn(className ?? "", className !== "card-name" && "truncate")} title={value}>
          {value}
        </p>
      ) : (
        <p aria-hidden className="card-blank" />
      )}
    </div>
  );
}

/** The card's face. Everything is sized by its width, so it can hang large or small. */
export function LibraryCard({ face, stamped }: { face: CardFace; stamped?: boolean }) {
  const language = languageOf(face.language);
  return (
    <div className="library-card">
      <span aria-hidden className="card-slot" />
      <header className="card-head">
        <p className="card-brand">
          Smriti <span lang="hi">स्मृति</span>
        </p>
        <p className="card-kind">Library card</p>
      </header>

      <div className="card-body">
        <div className="flex items-center gap-[4cqw]">
          <span aria-hidden className="card-photo">
            {face.photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- Clerk-hosted avatar, tiny
              <img src={face.photo} alt="" className="size-full object-cover" draggable={false} />
            ) : (
              face.name && initials(face.name)
            )}
          </span>
          <div className="min-w-0 flex-1">
            <Line label="Reader" value={face.name} className="card-name" />
          </div>
        </div>
        <Line label="Email" value={face.email} className="card-text" />
        <Line label="I think in" value={language?.label} lang={language?.code} className="card-language" />
        <div className="grid grid-cols-[1.25fr_1fr] gap-[4cqw]">
          <Line label="Card no." value={face.number ?? "SM ••• •••"} className="card-text card-number" />
          <Line label="Issued" value={face.issued ? DATE.format(new Date(face.issued)) : undefined} className="card-text" />
        </div>
        {stamped && (
          <span aria-hidden className="card-stamp">
            Issued
          </span>
        )}
      </div>

      {/* The building the card opens */}
      <svg aria-hidden viewBox="0 0 200 46" className="card-art">
        <path d="M4 44V20h52V8h72v12h68v24M56 44V20M128 20v8H72M72 28v16M4 28h52M128 28h68M4 36h52M128 36h68M17 20v24M30 20v24M43 20v24M145 20v24M162 20v24M179 20v24M66 12v10M70 12v10M84 12v10M88 12v10M102 12v10M106 12v10M118 12v10M94 44V32h12v12M100 32v12" />
      </svg>
    </div>
  );
}
