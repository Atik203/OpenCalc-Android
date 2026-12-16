import { screensSection, screenshots } from "@/content/screenshots";
import { secHead, secHeadLead, secHeadTitle, section, wrap } from "@/lib/styles";

export function Screens() {
  return (
    <section id="screens" className={section}>
      <div className={wrap}>
        <div className={secHead}>
          <h2 className={secHeadTitle}>{screensSection.title}</h2>
          <p className={secHeadLead}>{screensSection.lead}</p>
        </div>
        <div className="grid grid-cols-4 gap-4 [@media(max-width:1020px)]:grid-cols-2 [@media(max-width:560px)]:grid-cols-2 [@media(max-width:560px)]:gap-[10px]">
          {screenshots.map((shot) => (
            <figure
              key={shot.src}
              className="m-0 rounded-card border border-line bg-[linear-gradient(180deg,rgba(255,255,255,0.05)_0%,rgba(255,255,255,0.02)_100%)] px-3 pt-3 pb-4 text-center transition duration-[180ms] ease-[ease] hover:-translate-y-[3px] hover:border-[rgba(122,172,255,0.35)] [@media(max-width:560px)]:px-2 [@media(max-width:560px)]:pt-2 [@media(max-width:560px)]:pb-3"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={shot.src}
                width={520}
                height={1156}
                loading="lazy"
                alt={shot.alt}
                className="h-auto w-full rounded-[15px] border border-white/8 bg-[#0c1018]"
              />
              <b className="mt-3 block text-[14px] font-750 tracking-[-0.005em] [@media(max-width:560px)]:text-[12.5px]">
                {shot.model}
              </b>
              <span className="mt-[3px] block text-[11.5px] text-muted">{shot.finish}</span>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
