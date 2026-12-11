import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { renderInline, renderMarkdown } from "./mini";

const html = (nodes: ReturnType<typeof renderMarkdown>): string =>
  renderToStaticMarkup(<>{nodes}</>);

describe("renderInline", () => {
  test("bold, italic and code", () => {
    const out = html(renderInline("a **b** _c_ `d`"));
    expect(out).toContain("<strong>b</strong>");
    expect(out).toContain("<em>c</em>");
    expect(out).toContain("<code");
    expect(out).toContain(">d</code>");
  });

  test("safe external link opens in a new tab", () => {
    const out = html(renderInline("see [docs](https://example.com/x)"));
    expect(out).toContain('href="https://example.com/x"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain(">docs</a>");
  });

  test("unsafe link scheme is left as literal text, not an anchor", () => {
    const out = html(renderInline("[x](javascript:alert(1))"));
    expect(out).not.toContain("<a ");
    expect(out).toContain("javascript:alert(1)");
  });

  test("plain text is escaped, no markup injected", () => {
    const out = html(renderInline("1 < 2 & 3 > 0"));
    expect(out).toContain("1 &lt; 2 &amp; 3 &gt; 0");
  });
});

describe("renderMarkdown", () => {
  test("heading levels map to h4/h5/h6", () => {
    const out = html(renderMarkdown("# Big\n## Mid\n### Small"));
    expect(out).toContain("<h4");
    expect(out).toContain(">Big</h4>");
    expect(out).toContain("<h5");
    expect(out).toContain("<h6");
  });

  test("bullet run becomes one ul", () => {
    const out = html(renderMarkdown("- one\n- two\n- three"));
    expect(out.match(/<ul/g)?.length).toBe(1);
    expect(out.match(/<li/g)?.length).toBe(3);
  });

  test("numbered run becomes one ol", () => {
    const out = html(renderMarkdown("1. a\n2. b"));
    expect(out).toContain("<ol");
    expect(out.match(/<li/g)?.length).toBe(2);
  });

  test("blank line separates paragraphs; single newline is a line break", () => {
    const out = html(renderMarkdown("line a\nline b\n\npara two"));
    expect(out.match(/<p/g)?.length).toBe(2);
    expect(out).toContain("<br");
  });

  test("mixed note renders headings, list and inline together", () => {
    const out = html(renderMarkdown("# Status\nAll **green**.\n\n- api ok\n- db ok"));
    expect(out).toContain(">Status</h4>");
    expect(out).toContain("<strong>green</strong>");
    expect(out).toContain("<ul");
  });
});
