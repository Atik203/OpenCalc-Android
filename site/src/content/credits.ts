import type { Credit } from "./types";

export const creditsSection = {
  title: "Credits & attribution",
  lead: "OpenCalc for Android stands on the work of others. Full credit and thanks to:",
} as const;

export const credits: Credit[] = [
  {
    tag: "Original web app",
    title: "Azizul Haque Nafis",
    body: "Original OpenCalc web design and single-file calculator implementation. The `OpenCalc 991-EX.html` web app — Casio-style rendering, math engine integration and UI concept — comes from his work. This Android project wraps it in a native shell, haptics, settings, typography tuning and update tooling.",
    links: [
      {
        label: "nafis.is-a.dev/projects/opencalc",
        href: "https://nafis.is-a.dev/projects/opencalc/",
        icon: "globe",
      },
      {
        label: "github.com/azizulhaquenafis",
        href: "https://github.com/azizulhaquenafis",
        icon: "github",
      },
    ],
  },
  {
    tag: "Product design & reference",
    title: "CASIO — ClassWiz Emulator & calculators",
    body: "The official [CASIO ClassWiz Emulator (ClassPad.net)](https://edu.casio.com/intl/software/emulators/classwiz-cpnet/) and the CASIO fx-991EX, fx-991CW, fx-991ES PLUS and fx-100MS calculators were used as the visual and behavioural reference for this app. **CASIO**, **ClassWiz**, **Natural-V.P.A.M.**, **S-V.P.A.M.** and the model names are trademarks or registered trademarks of CASIO Computer Co., Ltd.",
    links: [
      {
        label: "CASIO ClassWiz Emulator",
        href: "https://edu.casio.com/intl/software/emulators/classwiz-cpnet/",
        icon: "external",
      },
    ],
  },
];

export const creditsFineprint =
  "**Disclaimer:** This is an unofficial, non-commercial personal project — not affiliated with, sponsored, endorsed by or licensed by CASIO Computer Co., Ltd. Product names, key layouts, trade dress and UI designs remain the property of their respective owners and appear here only for study, interoperability and personal offline use. Bundled libraries inside the web app: Math.js (Apache-2.0), fraction.js (MIT), complex.js (MIT), decimal.js (MIT), QR generator (MIT). Native shell built with [Capacitor 9](https://capacitorjs.com). If you are a rights holder and want something changed or removed, please [open an issue](https://github.com/Atik203/OpenCalc-Android/issues).";
