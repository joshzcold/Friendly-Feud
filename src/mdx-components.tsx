import { slugify } from "@/components/Help";
import type { MDXComponents } from "mdx/types";
import Image, { ImageProps } from "next/image";

const components: MDXComponents = {
  h1: ({ children }) => <h1 className="pb-4 text-4xl font-extrabold text-foreground">{children}</h1>,
  h2: ({ children }) => (
    <h2
      id={slugify(children)}
      className="mt-10 scroll-mt-24 border-b-2 border-secondary-500 pb-2 pt-4 text-2xl font-bold text-foreground"
    >
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 id={slugify(children)} className="scroll-mt-24 pb-2 pt-6 text-lg font-bold text-foreground">
      {children}
    </h3>
  ),
  h4: ({ children }) => <h4 className="py-4 text-base font-bold text-foreground">{children}</h4>,
  hr: () => <hr className="my-6 border-secondary-500"></hr>,
  blockquote: ({ children }) => (
    <blockquote className="my-2 rounded-r-lg border-l-4 border-secondary-700 bg-secondary-200 px-6 text-foreground">
      {children}
    </blockquote>
  ),
  a: ({ children, href }) => (
    <a href={href} className="font-semibold text-foreground underline decoration-2 underline-offset-2">
      {children}
    </a>
  ),
  code: ({ children }) => (
    <code className="rounded bg-secondary-300 px-1.5 py-0.5 font-mono text-sm text-foreground">{children}</code>
  ),
  strong: ({ children }) => <strong className="font-bold text-foreground">{children}</strong>,
  p: ({ children }) => <p className="py-2 leading-relaxed text-foreground">{children}</p>,
  pre: ({ children }) => (
    <pre className="my-4 overflow-x-auto rounded-xl bg-secondary-300 p-4 text-foreground [&_code]:bg-transparent [&_code]:p-0">
      {children}
    </pre>
  ),
  ol: ({ children }) => <ol className="list-decimal space-y-1 py-2 pl-6 text-foreground">{children}</ol>,
  ul: ({ children }) => <ul className="list-disc space-y-1 py-2 pl-6 text-foreground">{children}</ul>,

  img: (props) => (
    <Image
      sizes="100vw"
      className="my-4 rounded-xl border-2 border-secondary-500"
      style={{ width: "100%", height: "auto" }}
      {...(props as ImageProps)}
    />
  ),
};

export function useMDXComponents(): MDXComponents {
  return components;
}
