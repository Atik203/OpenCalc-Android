import { tourCards, tourSection } from "@/content/tour";
import { RichText } from "@/lib/rich-text";
import {
  eyebrow,
  eyebrowDot,
  secHeadLead,
  secHeadTitle,
  section,
  wrap,
} from "@/lib/styles";
import { ArrowRightIcon } from "./icons";

export function FeatureTour() {
  return (
    <section id="tour" className={section}>
      <div className={wrap}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="max-w-[660px]">
            <span className={eyebrow}>
              <span className={eyebrowDot} />
              {tourSection.eyebrow}
            </span>
            <h2 className={secHeadTitle}>{tourSection.title}</h2>
            <p className={secHeadLead}>{tourSection.lead}</p>
          </div>
          <span
            className="inline-flex items-center gap-2 pb-1 text-[12.5px] font-semibold whitespace-nowrap text-dim [@media(max-width:560px)]:hidden"
            aria-hidden="true"
          >
            {tourSection.hint}
            <ArrowRightIcon size={17} className="text-[#9dc0ff]" />
          </span>
        </div>

        <div
          className="tour-rail flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-pl-[2px] px-[2px] pt-1 pb-[18px] [scrollbar-color:rgba(122,172,255,0.34)_transparent] [scrollbar-width:thin] [-webkit-overflow-scrolling:touch]"
          role="list"
          aria-label={tourSection.railLabel}
          tabIndex={0}
        >
          {tourCards.map((card) => (
            <article
              key={card.image}
              className="flex flex-[0_0_272px] snap-start flex-col rounded-card border border-line bg-[linear-gradient(180deg,rgba(255,255,255,0.05)_0%,rgba(255,255,255,0.02)_100%)] px-3 pt-3 pb-4 transition duration-[180ms] ease-[ease] hover:-translate-y-[3px] hover:border-[rgba(122,172,255,0.38)] [@media(max-width:560px)]:flex-[0_0_min(76vw,272px)]"
              role="listitem"
            >
              <a
                className="block aspect-[520/1156] w-full overflow-hidden rounded-[15px] border border-white/8 bg-[#0c1018]"
                href={card.image}
                target="_blank"
                rel="noopener"
                aria-label={card.openLabel}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={card.image}
                  width={520}
                  height={1156}
                  loading="lazy"
                  alt={card.alt}
                  className="block size-full object-cover"
                />
              </a>
              <div className="mx-0.5 mt-[13px] flex items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-[3px] text-[10px] leading-[1.2] font-750 tracking-[0.05em] uppercase ${
                    card.gold
                      ? "border-[rgba(235,208,115,0.34)] bg-[rgba(235,208,115,0.12)] text-gold"
                      : "border-[rgba(122,172,255,0.3)] bg-[rgba(74,140,240,0.14)] text-[#b8d4ff]"
                  }`}
                >
                  {card.version}
                </span>
              </div>
              <h3 className="mx-0.5 mt-[9px] mb-1.5 text-[16px] leading-[1.2] font-750 tracking-[-0.01em]">
                {card.title}
              </h3>
              <p className="mx-0.5 my-0 text-[12.8px] leading-[1.55] text-muted">
                <RichText text={card.body} />
              </p>
              <span className="mx-0.5 mt-[9px] block text-[11.5px] leading-[1.45] font-semibold text-dim">
                {card.where}
              </span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
