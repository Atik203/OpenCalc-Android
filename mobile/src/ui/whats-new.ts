import { el } from "./dom";
import { getSheetBody } from "./state";
import { appInfo, updateState } from "../shell/updates";

function appendInlineMarkdown(parent: HTMLElement, text: unknown): void {
  const src = String(text || "");
  const re =
    /`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|(^|[^\w])_([^_\n]+)_(?=$|[^\w])/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(src))) {
    if (match.index > last) parent.append(document.createTextNode(src.slice(last, match.index)));
    if (match[1] !== undefined) {
      parent.append(el("code", "oc-md-code", match[1]));
    } else if (match[2] !== undefined) {
      let safe = false;
      try {
        const parsed = new URL(match[3]);
        safe = parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch (_) {}
      if (safe) {
        const link = el("a", "oc-md-link", match[2]);
        link.href = match[3];
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        parent.append(link);
      } else {
        parent.append(document.createTextNode(match[0]));
      }
    } else if (match[4] !== undefined) {
      parent.append(el("strong", "", match[4]));
    } else if (match[5] !== undefined) {
      parent.append(el("strong", "", match[5]));
    } else if (match[6] !== undefined) {
      parent.append(el("em", "", match[6]));
    } else if (match[8] !== undefined) {
      if (match[7]) parent.append(document.createTextNode(match[7]));
      parent.append(el("em", "", match[8]));
    }
    last = re.lastIndex;
  }
  if (last < src.length) parent.append(document.createTextNode(src.slice(last)));
}

function renderMarkdownBlocks(container: HTMLElement, markdown: unknown): void {
  const src = String(markdown || "")
    .replace(/\r\n?/g, "\n")
    .slice(0, 20000);
  const lines = src.split("\n");
  let i = 0;
  let paragraph: string[] = [];
  let listEl: HTMLElement | null = null;
  let listType = "";

  function flushParagraph(): void {
    if (!paragraph.length) return;
    const p = el("p", "oc-md-p");
    paragraph.forEach(function (line, idx) {
      const hardBreak = / {2,}$|\\$/.test(line);
      const content = line.replace(/ {2,}$/, "").replace(/\\$/, "");
      appendInlineMarkdown(p, content);
      if (idx < paragraph.length - 1) {
        if (hardBreak) p.append(el("br"));
        else p.append(document.createTextNode(" "));
      }
    });
    container.append(p);
    paragraph = [];
  }

  function closeList(): void {
    listEl = null;
    listType = "";
  }

  while (i < lines.length) {
    const line = lines[i];

    if (/^\s*```/.test(line)) {
      flushParagraph();
      closeList();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const pre = el("pre", "oc-md-pre");
      pre.append(el("code", "", codeLines.join("\n")));
      container.append(pre);
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      closeList();
      i++;
      continue;
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      flushParagraph();
      closeList();
      const level = heading[1].length;
      const tag = level === 1 ? "h3" : level === 2 ? "h4" : ("h5" as "h3" | "h4" | "h5");
      const h = el(tag, "oc-md-h oc-md-h" + Math.min(level, 4));
      appendInlineMarkdown(h, heading[2]);
      container.append(h);
      i++;
      continue;
    }

    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      flushParagraph();
      closeList();
      container.append(el("hr", "oc-md-hr"));
      i++;
      continue;
    }

    if (/^\s{0,3}>\s?/.test(line)) {
      flushParagraph();
      closeList();
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
        i++;
      }
      const quote = el("blockquote", "oc-md-quote");
      const qp = el("p", "oc-md-p");
      quoteLines.forEach(function (ql, idx) {
        if (idx) qp.append(el("br"));
        appendInlineMarkdown(qp, ql);
      });
      quote.append(qp);
      container.append(quote);
      continue;
    }

    const ul = /^\s{0,3}[-*•]\s+(.*)$/.exec(line);
    if (ul) {
      flushParagraph();
      if (!listEl || listType !== "ul") {
        listEl = el("ul", "oc-md-list");
        listType = "ul";
        container.append(listEl);
      }
      const li = el("li");
      appendInlineMarkdown(li, ul[1]);
      listEl.append(li);
      i++;
      continue;
    }

    const ol = /^\s{0,3}\d+[.)]\s+(.*)$/.exec(line);
    if (ol) {
      flushParagraph();
      if (!listEl || listType !== "ol") {
        listEl = el("ol", "oc-md-list oc-md-ol");
        listType = "ol";
        container.append(listEl);
      }
      const li = el("li");
      appendInlineMarkdown(li, ol[1]);
      listEl.append(li);
      i++;
      continue;
    }

    closeList();
    paragraph.push(line);
    i++;
  }
  flushParagraph();
}

export function renderWhatsNewView(): void {
  const sheetBody = getSheetBody();
  sheetBody.dataset.view = "whatsnew";
  const latest = updateState.latest;
  const version = latest && latest.version ? latest.version : appInfo.versionName;
  const titleEl = document.getElementById("oc-sheet-title");
  const subEl = document.getElementById("oc-sheet-sub");
  const backBtn = document.getElementById("oc-history-back");
  if (titleEl) titleEl.textContent = "What's new";
  if (subEl) subEl.textContent = "OpenCalc v" + version;
  if (backBtn) backBtn.hidden = false;

  const frag = document.createDocumentFragment();
  const wrap = el("div", "oc-whatsnew");
  const md = el("div", "oc-md");
  const bodyText = latest ? String(latest.body || "").trim() : "";
  if (bodyText) {
    renderMarkdownBlocks(md, bodyText);
  } else if (latest && latest.notes) {
    md.append(el("p", "oc-md-p", latest.notes));
  } else {
    md.append(el("p", "oc-md-p", "No release notes were published for this version."));
  }
  wrap.append(md);
  if (latest && latest.releaseUrl && /^https:\/\//i.test(latest.releaseUrl)) {
    const foot = el("p", "oc-whatsnew-foot");
    const link = el("a", "oc-md-link", "View release on GitHub");
    link.href = latest.releaseUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    foot.append(link);
    wrap.append(foot);
  }
  frag.append(wrap);
  sheetBody.replaceChildren(frag);
  sheetBody.scrollTop = 0;
}
