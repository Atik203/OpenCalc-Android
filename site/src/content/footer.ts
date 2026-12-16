import type { NavLink } from "./types";

export const footer = {
  copyrightPrefix: "© ",
  copyrightSuffix:
    " OpenCalc for Android · unofficial personal project · not affiliated with CASIO.",
  links: [
    { href: "https://github.com/Atik203/OpenCalc-Android", label: "GitHub repository" },
    { href: "https://github.com/Atik203/OpenCalc-Android/releases", label: "All releases" },
    { href: "https://obtainium.imranr.dev/", label: "Obtainium" },
    { href: "https://github.com/Atik203/OpenCalc-Android/issues", label: "Report an issue" },
    { href: "https://nafis.is-a.dev/projects/opencalc/", label: "Original web app" },
  ] satisfies NavLink[],
} as const;
