import {
  installFineprint,
  installNote,
  installSection,
  installSteps,
} from "@/content/install";
import { INITIAL_INSTALL_APK_SIZE } from "@/lib/github";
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
import { ApkSize } from "./ReleaseLinks";
import { ExternalIcon } from "./icons";

export function Install() {
  return (
    <section id="install" className={section}>
      <div className={wrap}>
        <div className={secHead}>
          <h2 className={secHeadTitle}>{installSection.title}</h2>
          <p className={secHeadLead}>{installSection.lead}</p>
        </div>

        <div className="grid grid-cols-3 gap-[14px] [@media(max-width:900px)]:grid-cols-1">
          {installSteps.map((step) => (
            <div
              key={step.number}
              className="relative rounded-card border border-line bg-card px-5 pt-[22px] pb-5"
            >
              <div className="mb-[14px] grid size-[30px] place-items-center rounded-[10px] bg-[linear-gradient(180deg,#a8c8ff,#5b9bff)] text-[13px] font-extrabold text-[#0a1220]">
                {step.number}
              </div>
              <h3 className="mb-1.5 text-[15.5px] font-750">{step.title}</h3>
              <p className="text-[13px] leading-[1.58] text-muted [&_a]:text-[#a8c7ff] [&_a]:underline [&_code]:rounded-[6px] [&_code]:bg-white/8 [&_code]:px-[5px] [&_code]:py-px [&_code]:font-mono [&_code]:text-[11.5px] [&_code]:text-[#dbe8fb]">
                <RichText
                  text={step.body}
                  slots={{ apkSize: <ApkSize initial={INITIAL_INSTALL_APK_SIZE} /> }}
                />
              </p>
            </div>
          ))}
        </div>

        <div className="mt-[14px] flex flex-wrap items-center justify-between gap-x-[18px] gap-y-3 rounded-2xl border border-line bg-card px-[18px] py-4">
          <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-1">
            <strong className="text-[14px] font-750 tracking-[-0.005em] text-[#eef3fb]">
              {installNote.title}
            </strong>
            <span className="text-[12.8px] leading-[1.55] text-muted [&_code]:rounded-[6px] [&_code]:bg-white/8 [&_code]:px-[5px] [&_code]:py-px [&_code]:font-mono [&_code]:text-[11px] [&_code]:break-all [&_code]:text-[#dbe8fb]">
              <RichText text={installNote.body} />
            </span>
          </div>
          <a
            className={pillLink}
            href={installNote.linkHref}
            target="_blank"
            rel="noopener"
          >
            {installNote.linkLabel}
            <ExternalIcon size={14} />
          </a>
        </div>

        <p className={fineprint}>{installFineprint}</p>
      </div>
    </section>
  );
}
