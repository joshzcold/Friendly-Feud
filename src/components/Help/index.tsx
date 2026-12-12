import ThemeSwitcher from "@/components/Admin/ThemeSwitcher";
import { ArrowLeft, Info, Lightbulb, TriangleAlert } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ReactNode } from "react";

export function slugify(text: ReactNode): string {
  const flat = Array.isArray(text) ? text.join("") : String(text ?? "");
  return flat
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

interface HelpLayoutProps {
  sections: string[];
  children: ReactNode;
}

export function HelpLayout({ sections, children }: HelpLayoutProps) {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b-2 border-secondary-500 bg-background">
        <div className="mx-auto flex max-w-6xl flex-row items-center justify-between gap-3 px-4 py-3">
          <Link
            href="/"
            id="backToLoginButton"
            className="inline-flex items-center gap-2 rounded-xl border-2 border-secondary-700 bg-secondary-300 px-4 py-2 font-semibold text-foreground hover:bg-secondary-500"
          >
            <ArrowLeft size={18} />
            Back to the game
          </Link>
          <ThemeSwitcher setGame={() => {}} send={() => {}} game={{ settings: { theme: "default" } }} />
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Help sections" className="hidden lg:block">
          <div className="sticky top-24 flex flex-col gap-1">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-foreground opacity-60">On this page</p>
            {sections.map((section) => (
              <a
                key={section}
                href={`#${slugify(section)}`}
                className="rounded-lg px-3 py-1.5 text-sm font-semibold text-foreground hover:bg-secondary-300"
              >
                {section}
              </a>
            ))}
          </div>
        </nav>
        <article className="min-w-0 max-w-3xl">{children}</article>
      </div>
    </div>
  );
}

const CALLOUTS = {
  tip: { icon: Lightbulb, className: "border-success-700 bg-success-200" },
  note: { icon: Info, className: "border-primary-700 bg-primary-200" },
  warning: { icon: TriangleAlert, className: "border-warning-700 bg-warning-200" },
};

export function Callout({ type = "tip", children }: { type?: keyof typeof CALLOUTS; children: ReactNode }) {
  const { icon: Icon, className } = CALLOUTS[type];
  return (
    <div className={`my-4 flex flex-row gap-3 rounded-xl border-l-4 p-4 text-black ${className}`}>
      <Icon size={20} className="mt-0.5 shrink-0" />
      <div className="[&_a]:text-black [&_code]:text-black [&_p]:py-0 [&_p]:text-black [&_strong]:text-black">
        {children}
      </div>
    </div>
  );
}

export function Screenshot({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  return (
    <figure className="my-6">
      <Image
        src={src}
        alt={alt}
        width={1280}
        height={900}
        sizes="(min-width: 1024px) 768px, 100vw"
        className="h-auto w-full rounded-xl border-2 border-secondary-500 shadow-md"
      />
      {caption && <figcaption className="mt-2 text-center text-sm text-foreground opacity-70">{caption}</figcaption>}
    </figure>
  );
}

export function Steps({ children }: { children: ReactNode }) {
  return <div className="my-4 flex flex-col gap-3 [counter-reset:step]">{children}</div>;
}

export function Step({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-row gap-4 rounded-xl border-2 border-secondary-500 bg-secondary-200 p-4 [counter-increment:step]">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-700 font-bold text-white before:content-[counter(step)]" />
      <div className="min-w-0 text-foreground [&_p]:py-1">
        <p className="font-bold">{title}</p>
        {children}
      </div>
    </div>
  );
}

export function ControlList({ children }: { children: ReactNode }) {
  return <dl className="my-4 grid gap-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">{children}</dl>;
}

export function Control({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <dt className="rounded-lg bg-secondary-300 px-3 py-2 font-bold text-foreground">{name}</dt>
      <dd className="px-1 py-2 text-foreground">{children}</dd>
    </>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border-2 border-b-4 border-secondary-700 bg-secondary-200 px-1.5 font-mono text-sm text-foreground">
      {children}
    </kbd>
  );
}
