import { features, featuresSection } from "@/content/features";
import { RichText } from "@/lib/rich-text";
import { secHead, secHeadLead, secHeadTitle, section, wrap } from "@/lib/styles";
import { FeatureIcon } from "./icons";

export function Features() {
  return (
    <section id="features" className={section}>
      <div className={wrap}>
        <div className={secHead}>
          <h2 className={secHeadTitle}>{featuresSection.title}</h2>
          <p className={secHeadLead}>{featuresSection.lead}</p>
        </div>
        <div className="grid grid-cols-4 gap-[14px] [@media(max-width:1020px)]:grid-cols-2 [@media(max-width:560px)]:grid-cols-1">
          {features.map((feature) => (
            <article
              key={feature.title}
              className="rounded-card border border-line bg-card px-[18px] pt-5 pb-[19px] transition duration-[180ms] ease-[ease] hover:-translate-y-0.5 hover:border-[rgba(122,172,255,0.34)] hover:bg-white/[0.055]"
            >
              <div
                className={`mb-[14px] grid size-10 place-items-center rounded-xl border ${
                  feature.gold
                    ? "border-[rgba(235,208,115,0.28)] bg-[linear-gradient(180deg,rgba(235,208,115,0.2),rgba(235,208,115,0.06))] text-gold"
                    : "border-[rgba(122,172,255,0.24)] bg-[linear-gradient(180deg,rgba(74,140,240,0.22),rgba(74,140,240,0.08))] text-[#9dc0ff]"
                }`}
              >
                <FeatureIcon name={feature.icon} size={20} />
              </div>
              <h3 className="mb-1.5 text-[15px] font-750 tracking-[-0.01em]">{feature.title}</h3>
              <p className="text-[12.8px] leading-[1.58] text-muted">
                <RichText text={feature.body} />
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
