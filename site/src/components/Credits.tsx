import { credits, creditsFineprint, creditsSection } from "@/content/credits";
import { RichText } from "@/lib/rich-text";
import {
  fineprint,
  pillLink,
  secHead,
  secHeadLead,
  secHeadTitle,
  section,
  wrap,
} from "@/lib/styles";
import { PillIcon } from "./icons";

export function Credits() {
  return (
    <section id="credits" className={section}>
      <div className={wrap}>
        <div className={secHead}>
          <h2 className={secHeadTitle}>{creditsSection.title}</h2>
          <p className={secHeadLead}>{creditsSection.lead}</p>
        </div>

        <div className="grid grid-cols-2 gap-[14px] [@media(max-width:900px)]:grid-cols-1">
          {credits.map((credit) => (
            <article
              key={credit.title}
              className="rounded-card border border-line bg-card px-[22px] pt-[22px] pb-5"
            >
              <div className="mb-2.5 inline-flex items-center gap-1.5 text-[10.5px] font-750 tracking-[0.09em] text-gold uppercase">
                {credit.tag}
              </div>
              <h3 className="mb-2 text-[17px] font-extrabold tracking-[-0.01em]">
                {credit.title}
              </h3>
              <p className="mb-3 text-[13px] leading-[1.62] text-muted last:mb-0 [&_a]:text-[#a8c7ff] [&_a]:underline [&_a]:decoration-[rgba(168,199,255,0.4)] [&_a]:underline-offset-[3px] [&_a:hover]:text-[#cfe0ff]">
                <RichText text={credit.body} />
              </p>
              <div className="flex flex-wrap gap-2">
                {credit.links.map((link) => (
                  <a
                    key={link.href}
                    className={pillLink}
                    href={link.href}
                    target="_blank"
                    rel="noopener"
                  >
                    <PillIcon name={link.icon} size={14} />
                    {link.label}
                  </a>
                ))}
              </div>
            </article>
          ))}
        </div>

        <p className={fineprint}>
          <RichText text={creditsFineprint} />
        </p>
      </div>
    </section>
  );
}
