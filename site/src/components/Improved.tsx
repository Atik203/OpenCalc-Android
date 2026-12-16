import { compareRows, improvedSection } from "@/content/improved";
import { secHead, secHeadLead, secHeadTitle, section, wrap } from "@/lib/styles";
import { CheckIcon } from "./icons";

const compareGrid =
  "grid grid-cols-[1.05fr_1fr_1.05fr] items-center gap-[14px] px-5 py-[13px] [@media(max-width:900px)]:grid-cols-1 [@media(max-width:900px)]:gap-1 [@media(max-width:900px)]:px-4 [@media(max-width:900px)]:py-[13px]";

export function Improved() {
  return (
    <section id="improved" className={section}>
      <div className={wrap}>
        <div className={secHead}>
          <h2 className={secHeadTitle}>{improvedSection.title}</h2>
          <p className={secHeadLead}>{improvedSection.lead}</p>
        </div>

        <div
          className="overflow-hidden rounded-[24px] border border-line bg-[linear-gradient(180deg,rgba(255,255,255,0.045)_0%,rgba(255,255,255,0.015)_100%)]"
          role="table"
          aria-label={improvedSection.tableLabel}
        >
          <div
            className={`${compareGrid} border-b border-white/7 bg-white/2 text-[11.5px] font-750 tracking-[0.08em] text-dim uppercase`}
            role="row"
          >
            <span role="columnheader">{improvedSection.headers.area}</span>
            <span className="[@media(max-width:900px)]:hidden" role="columnheader">
              {improvedSection.headers.web}
            </span>
            <span
              className="text-[#9dc0ff] [@media(max-width:900px)]:hidden"
              role="columnheader"
            >
              {improvedSection.headers.native}
            </span>
          </div>

          {compareRows.map((row) => (
            <div
              key={row.label}
              className={`${compareGrid} border-b border-white/[0.055] text-[13px] last:border-b-0`}
              role="row"
            >
              <span className="font-bold text-[#eef3fb]" role="cell">
                {row.label}
              </span>
              <span
                className="text-muted [@media(max-width:900px)]:before:font-650 [@media(max-width:900px)]:before:text-dim [@media(max-width:900px)]:before:content-['Web:_']"
                role="cell"
              >
                {row.web}
              </span>
              <span
                className="flex items-start gap-2 font-semibold text-[#dbe8fb] [@media(max-width:900px)]:before:mr-[-2px] [@media(max-width:900px)]:before:font-750 [@media(max-width:900px)]:before:text-[#9dc0ff] [@media(max-width:900px)]:before:content-['Android:_']"
                role="cell"
              >
                <CheckIcon size={14} className="mt-0.5 flex-none text-[#6fe3a1]" />
                {row.app}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
