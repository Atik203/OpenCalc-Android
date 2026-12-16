import { webSection } from "@/content/web";
import { RichText } from "@/lib/rich-text";
import { btn, btnPrimary, btnWeb, section, wrap } from "@/lib/styles";
import { ExternalIcon } from "./icons";

export function WebApp() {
  return (
    <section id="web" className={section}>
      <div className={wrap}>
        <div className="grid grid-cols-[minmax(0,1.25fr)_auto] items-center gap-[26px] rounded-[26px] border border-[rgba(122,172,255,0.24)] bg-[radial-gradient(520px_260px_at_100%_0%,rgba(74,140,240,0.25),transparent_65%),linear-gradient(180deg,#101827_0%,#0a101b_100%)] px-8 py-[30px] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] [@media(max-width:900px)]:grid-cols-1 [@media(max-width:900px)]:px-[22px] [@media(max-width:900px)]:py-6">
          <div>
            <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[rgba(111,227,161,0.3)] bg-[rgba(111,227,161,0.1)] px-2.5 py-1 text-[11.5px] leading-none font-650 tracking-[0.02em] text-[#b6f0cf]">
              <span
                className="size-[7px] rounded-full bg-[#6fe3a1] shadow-[0_0_0_3px_rgba(111,227,161,0.16)]"
                aria-hidden="true"
              />
              {webSection.badge}
            </span>
            <h2 className="mb-2 text-[clamp(22px,3vw,30px)] leading-[1.15] font-extrabold tracking-[-0.025em]">
              {webSection.title}
            </h2>
            <p className="max-w-[560px] text-[14px] text-[#a6b5ca] [&_a]:text-[#a8c7ff] [&_a]:underline [&_a]:underline-offset-[3px]">
              <RichText text={webSection.body} />
            </p>
            <p className="mt-2.5 max-w-[560px] text-[12.5px] leading-[1.55] text-[#8696ad]">
              {webSection.offlineNote}
            </p>
          </div>
          <a
            className={`${btn} ${btnPrimary} ${btnWeb} [@media(max-width:900px)]:justify-self-start`}
            href={webSection.ctaHref}
            target="_blank"
            rel="noopener"
          >
            <ExternalIcon size={17} strokeWidth={2.2} />
            {webSection.ctaLabel}
          </a>
        </div>
      </div>
    </section>
  );
}
