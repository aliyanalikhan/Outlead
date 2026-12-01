import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { POLICY_LAST_UPDATED, POLICY_VERSION } from "@/content/legal/version";

/** A visibly unfinished value the owner still has to supply. */
export function Placeholder({ children }: { children: string }) {
  return <mark className="bg-muted px-1">[{children}]</mark>;
}

export const PostalAddress = () => <Placeholder>Postal address to be added</Placeholder>;

export const CONTACT = <a href="mailto:business@designkhan.com">business@designkhan.com</a>;

export type LegalSection = { id: string; heading: string; body: ReactNode };

export function LegalPage({ title, sections }: { title: string; sections: LegalSection[] }) {
  return (
    <article className="mx-auto w-full max-w-[720px] px-4 pt-16 pb-24 [overflow-wrap:anywhere] sm:px-6 [&_a]:text-primary [&_a]:underline-offset-4 [&_a:hover]:underline">
      <h1 className="text-2xl leading-[30px] font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Last updated {POLICY_LAST_UPDATED} · Version {POLICY_VERSION}
      </p>
      <div className="mt-6 flex items-start gap-2 rounded-[12px] border bg-sidebar p-4 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <p>Draft. This document will be reviewed by a lawyer before Outlead launches.</p>
      </div>
      <div className="mt-8">
        {sections.length > 5 && (
          <nav aria-label="Contents">
            <ol className="list-decimal space-y-1 pl-6 text-sm">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.heading}</a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        {sections.map((s) => (
          <section key={s.id} id={s.id}>
            <h2 className="mt-8 mb-2 text-base font-semibold">{s.heading}</h2>
            <div className="space-y-4 text-base text-foreground [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
              {s.body}
            </div>
          </section>
        ))}
      </div>
    </article>
  );
}
