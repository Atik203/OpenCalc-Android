// Shared Tailwind class fragments mirroring the original landing page styles.
// Size-specific fragments are kept separate from the base `.btn` so no two
// utilities in one class list fight over the same CSS property.

export const wrap =
  "mx-auto w-[min(1120px,calc(100%-40px))] [@media(max-width:560px)]:w-[calc(100%-28px)]";

export const section = "pt-[84px] [@media(max-width:560px)]:pt-[62px]";

export const eyebrow =
  "inline-flex items-center gap-2 rounded-full border border-[rgba(122,172,255,0.28)] bg-[rgba(74,140,240,0.12)] py-1.5 pr-3 pl-2 text-xs leading-[1.55] font-650 tracking-[0.02em] text-[#bdd5ff]";
export const eyebrowDot =
  "ml-[3px] size-[7px] rounded-full bg-[#6fe3a1] shadow-[0_0_0_4px_rgba(111,227,161,0.16)]";

export const secHead = "mb-[30px] max-w-[660px]";
export const secHeadTitle =
  "mt-3 mb-2.5 text-[clamp(26px,4vw,36px)] leading-[1.12] font-extrabold tracking-[-0.025em]";
export const secHeadLead = "m-0 text-[15.5px] text-muted";

/** Shared `.btn` core; pair with a size (btnMd / btnSm / btnHero / btnWeb) and a variant. */
export const btn =
  "inline-flex cursor-pointer items-center justify-center gap-[9px] border font-bold tracking-[0.005em] whitespace-nowrap transition duration-150 ease-[ease] active:translate-y-px active:scale-[0.985] [&_svg]:flex-none";
export const btnMd = "rounded-[13px] px-[18px] py-3 text-[14px]";
export const btnSm = "rounded-[11px] px-[14px] py-[9px] text-[13px]";
export const btnHero = "rounded-[13px] px-[21px] py-[14px] text-[14.5px]";
export const btnWeb = "rounded-[13px] px-[22px] py-[15px] text-[15px]";
export const btnPrimary =
  "border-[rgba(150,192,255,0.55)] bg-[linear-gradient(180deg,#5596f7_0%,#2f6fd4_100%)] text-white shadow-[0_16px_34px_-16px_rgba(74,140,240,0.95),inset_0_1px_0_rgba(255,255,255,0.28)] hover:brightness-[1.07]";
export const btnGhost =
  "border-line bg-white/[0.055] text-[#e7eef9] hover:border-line-strong hover:bg-white/10";

export const pillLink =
  "inline-flex items-center gap-[7px] rounded-[11px] border border-line bg-white/4 px-3 py-2 text-[12.5px] font-650 text-[#e6eefb] transition duration-150 ease-[ease] hover:border-line-strong hover:bg-white/9";

export const fineprint =
  "mx-0.5 mt-[14px] text-[11.5px] leading-[1.65] text-dim [&_a]:text-[#9fb6d8] [&_a]:underline [&_a]:underline-offset-2";
