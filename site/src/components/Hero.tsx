import type { ReactNode } from "react";
import { hero } from "@/content/hero";
import { INITIAL_HERO_APK_SIZE } from "@/lib/github";
import { btn, btnGhost, btnHero, btnPrimary, eyebrow, eyebrowDot, wrap } from "@/lib/styles";
import { ApkSize, DownloadApkLink, LatestVersion } from "./ReleaseLinks";
import {
  CheckIcon,
  DownloadIcon,
  GearIcon,
  GitHubIcon,
  GlobeIcon,
  HapticChipIcon,
  RefreshIcon,
  UpdateChipIcon,
} from "./icons";

const chipPosition: Record<string, string> = {
  haptic:
    "top-[12%] left-[-4%] [@media(max-width:900px)]:left-[2%]",
  gear:
    // `right-0!` keeps the <=560px override ahead of the <=900px rule regardless of emitted media-query order.
    "top-[43%] right-[-7%] [@media(max-width:900px)]:right-[2%] [@media(max-width:560px)]:right-0!",
  update:
    "bottom-[11%] left-[-7%] [@media(max-width:900px)]:left-[3%]",
};

const chipIcon: Record<string, ReactNode> = {
  haptic: <HapticChipIcon size={14} />,
  gear: <GearIcon size={14} />,
  update: <UpdateChipIcon size={14} />,
};

export function Hero() {
  return (
    <section className="overflow-x-clip pt-[46px] pb-2">
      <div className={`${wrap} grid grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] items-center gap-10 [@media(max-width:1020px)]:gap-[26px] [@media(max-width:900px)]:grid-cols-1`}>
        <div>
          <span className={eyebrow}>
            <span className={eyebrowDot} />
            {hero.eyebrowPrefix}
            <LatestVersion />
          </span>

          <h1 className="mt-5 mb-4 text-[clamp(34px,5.2vw,56px)] leading-[1.04] font-850 tracking-[-0.035em]">
            {hero.titleLead}
            <span className="bg-[linear-gradient(92deg,#8fb8ff_0%,#5b9bff_42%,#ebd073_100%)] bg-clip-text text-transparent">
              {hero.titleGradient}
            </span>
          </h1>

          <p className="mt-0 mb-[26px] max-w-[540px] text-[16.5px] leading-[1.62] text-[#a9b6ca]">
            {hero.leadBefore}
            <strong>{hero.leadStrong}</strong>
            {hero.leadAfter}
          </p>

          <div className="mb-4 flex flex-wrap gap-[11px]">
            <DownloadApkLink className={`${btn} ${btnPrimary} ${btnHero}`}>
              <DownloadIcon size={17} />
              {hero.downloadLabel}{" "}
              <ApkSize initial={INITIAL_HERO_APK_SIZE} />
            </DownloadApkLink>
            <a
              className={`${btn} ${btnGhost} ${btnHero}`}
              href={hero.webAppHref}
              target="_blank"
              rel="noopener"
            >
              <GlobeIcon size={16} />
              {hero.webAppLabel}
            </a>
            <a
              className={`${btn} ${btnGhost} ${btnHero}`}
              href={hero.sourceHref}
              target="_blank"
              rel="noopener"
            >
              <GitHubIcon size={16} />
              {hero.sourceLabel}
            </a>
            <a
              className={`${btn} ${btnGhost} ${btnHero}`}
              href={hero.obtainiumHref}
              target="_blank"
              rel="noopener"
            >
              <RefreshIcon size={16} />
              {hero.obtainiumLabel}
            </a>
          </div>

          <div className="mb-[26px] flex flex-wrap gap-x-4 gap-y-[7px] text-[12.5px] font-550 text-dim">
            {hero.notes.map((note) => (
              <span key={note} className="inline-flex items-center gap-1.5">
                <CheckIcon size={14} className="flex-none text-[#7ad3a0]" />
                {note}
              </span>
            ))}
          </div>

          <div className="grid max-w-[540px] grid-cols-4 gap-[9px] [@media(max-width:560px)]:grid-cols-2">
            {hero.stats.map((stat) => (
              <div key={stat.label} className="rounded-[15px] border border-line bg-card px-3 pt-3 pb-[11px]">
                <b className="block text-[18px] leading-[1.1] font-extrabold tracking-[-0.02em] text-[#f4f8ff]">
                  {stat.value}
                </b>
                <span className="mt-1 block text-[11px] leading-[1.3] font-semibold text-muted">
                  {stat.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div
          className="relative grid min-h-[620px] place-items-center [@media(max-width:900px)]:min-h-0 [@media(max-width:900px)]:px-0 [@media(max-width:900px)]:pt-5 [@media(max-width:900px)]:pb-2"
          aria-hidden="true"
        >
          <div className="pointer-events-none absolute size-[440px] rounded-full bg-[radial-gradient(circle,rgba(74,140,240,0.34),transparent_66%)] blur-[10px]" />
          <div className="relative w-[min(330px,100%)] rounded-[46px] border border-white/16 bg-[linear-gradient(160deg,#323a4b_0%,#121722_42%,#0b0f16_100%)] p-[11px] shadow-[0_44px_90px_-30px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_-2px_3px_rgba(0,0,0,0.6)]">
            <div className="relative overflow-hidden rounded-[36px] border border-black/70 bg-[#0c1018]">
              {/* Plain img keeps the static export self-contained without an optimizer */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={hero.phoneImage}
                width={520}
                height={1156}
                alt={hero.phoneAlt}
                className="aspect-[9/20] h-auto w-full object-cover"
              />
            </div>
          </div>

          {hero.chips.map((chip) => (
            <div
              key={chip.title}
              className={`absolute flex items-center gap-[9px] rounded-[14px] border border-white/13 bg-[rgba(13,18,28,0.86)] py-[9px] pr-[13px] pl-[10px] text-xs leading-[1.55] font-650 whitespace-nowrap text-[#e9eff9] shadow-[0_18px_38px_-18px_rgba(0,0,0,0.9)] backdrop-blur-[14px] [@media(max-width:560px)]:px-[10px] [@media(max-width:560px)]:py-[7px] [@media(max-width:560px)]:pl-2 [@media(max-width:560px)]:text-[11px] ${chipPosition[chip.icon]}`}
            >
              <i className="grid size-[26px] flex-none place-items-center rounded-[9px] bg-[rgba(74,140,240,0.18)] text-[#9dc0ff] not-italic">
                {chipIcon[chip.icon]}
              </i>
              <span>
                {chip.title}
                <small className="block text-[10px] leading-[1.2] font-semibold text-[#8696ad]">
                  {chip.detail}
                </small>
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
