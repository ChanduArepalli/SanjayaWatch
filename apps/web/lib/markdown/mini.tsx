// A tiny, dependency-free Markdown renderer for dashboard text notes. It supports the small
// subset people actually use in a note — headings, bold/italic, inline code, links, and bullet or
// numbered lists — and renders everything else as plain paragraphs. React escapes all text, and
// links are restricted to http(s) or root-relative URLs, so the output is safe to show as-is.
import type { ReactNode } from "react";

/** Split body text into block-level groups, then render each. */
export function renderMarkdown(text: string): ReactNode[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";

    if (line.trim() === "") {
      i += 1;
      continue;
    }

    // Heading: #, ##, ###
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1]?.length ?? 1;
      const content = renderInline(heading[2] ?? "");
      const cls =
        level === 1
          ? "mt-2 mb-1 text-base font-semibold first:mt-0"
          : level === 2
            ? "mt-2 mb-0.5 text-sm font-semibold first:mt-0"
            : "mt-1 mb-0.5 text-sm font-medium first:mt-0";
      if (level === 1) blocks.push(<h4 key={key++} className={cls}>{content}</h4>);
      else if (level === 2) blocks.push(<h5 key={key++} className={cls}>{content}</h5>);
      else blocks.push(<h6 key={key++} className={cls}>{content}</h6>);
      i += 1;
      continue;
    }

    // Unordered list: a run of "- " or "* " lines
    if (/^\s*[-*]\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i] ?? "")) {
        const item = (lines[i] ?? "").replace(/^\s*[-*]\s+/, "");
        items.push(<li key={items.length}>{renderInline(item)}</li>);
        i += 1;
      }
      blocks.push(
        <ul key={key++} className="my-1 list-disc pl-5">
          {items}
        </ul>,
      );
      continue;
    }

    // Ordered list: a run of "1. " lines
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i] ?? "")) {
        const item = (lines[i] ?? "").replace(/^\s*\d+\.\s+/, "");
        items.push(<li key={items.length}>{renderInline(item)}</li>);
        i += 1;
      }
      blocks.push(
        <ol key={key++} className="my-1 list-decimal pl-5">
          {items}
        </ol>,
      );
      continue;
    }

    // Paragraph: consecutive non-blank, non-block lines joined with <br/>
    const para: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() !== "" &&
      !/^(#{1,3})\s+/.test(lines[i] ?? "") &&
      !/^\s*[-*]\s+/.test(lines[i] ?? "") &&
      !/^\s*\d+\.\s+/.test(lines[i] ?? "")
    ) {
      para.push(lines[i] ?? "");
      i += 1;
    }
    blocks.push(
      <p key={key++} className="my-1 first:mt-0 last:mb-0">
        {para.flatMap((p, n) => {
          const inline = renderInline(p);
          return n === 0 ? inline : [<br key={`br-${n}`} />, ...inline];
        })}
      </p>,
    );
  }

  return blocks;
}

const SAFE_LINK = /^(https?:\/\/|\/)/;

/** Render inline spans: `code`, **bold**, *italic* / _italic_, [text](url). */
export function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let key = 0;

  // Earliest match across all inline patterns wins; code is checked first so markup inside it
  // is left literal.
  const patterns: { re: RegExp; node: (m: RegExpExecArray) => ReactNode }[] = [
    { re: /`([^`]+)`/, node: (m) => <code key={key} className="rounded bg-muted px-1 text-[0.85em]">{m[1]}</code> },
    {
      re: /\[([^\]]+)\]\(([^\s)]+)\)/,
      node: (m) => {
        const href = m[2] ?? "";
        if (!SAFE_LINK.test(href)) return m[0];
        const external = href.startsWith("http");
        return (
          <a
            key={key}
            href={href}
            className="text-primary hover:underline"
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          >
            {m[1]}
          </a>
        );
      },
    },
    { re: /\*\*([^*]+)\*\*/, node: (m) => <strong key={key}>{renderInline(m[1] ?? "")}</strong> },
    { re: /\*([^*\n]+)\*/, node: (m) => <em key={key}>{renderInline(m[1] ?? "")}</em> },
    { re: /_([^_\n]+)_/, node: (m) => <em key={key}>{renderInline(m[1] ?? "")}</em> },
  ];

  while (rest.length > 0) {
    let best: { index: number; length: number; node: ReactNode } | null = null;
    for (const { re, node } of patterns) {
      const m = re.exec(rest);
      if (m && (best === null || m.index < best.index)) {
        best = { index: m.index, length: m[0].length, node: node(m) };
      }
    }
    if (best === null) {
      out.push(rest);
      break;
    }
    if (best.index > 0) out.push(rest.slice(0, best.index));
    out.push(best.node);
    key += 1;
    rest = rest.slice(best.index + best.length);
  }

  return out;
}
