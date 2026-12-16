import { footer } from "@/content/footer";
import { wrap } from "@/lib/styles";
import { FooterYear } from "./FooterYear";

export function Footer({ initialYear }: { initialYear: number }) {
  return (
    <footer className="mt-[84px] border-t border-white/7 pt-7 pb-9">
      <div
        className={`${wrap} flex flex-wrap items-center justify-between gap-x-6 gap-y-[14px] text-[12.5px] text-dim`}
      >
        <div>
          {footer.copyrightPrefix}
          <FooterYear initialYear={initialYear} />
          {footer.copyrightSuffix}
        </div>
        <div className="flex flex-wrap gap-x-[18px] gap-y-1.5">
          {footer.links.map((link) => (
            <a
              key={link.href}
              className="font-semibold text-[#a9b9d0] hover:text-white"
              href={link.href}
              target="_blank"
              rel="noopener"
            >
              {link.label}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
