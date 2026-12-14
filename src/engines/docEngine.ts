function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function unescapeHtml(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

function renderInlineMarkdown(line: string): string {
  let out = escapeHtml(line);
  // inline code
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  // links (safe http/https/mailto/# only)
  out = out.replace(
    /\[([^\]]+)\]\(((?:https?:\/\/|mailto:|#|\/)[^)]+)\)/g,
    '<a href="$2" rel="noopener noreferrer">$1</a>'
  );
  // bold + italic
  out = out.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  return out;
}

export function markdownToHtmlFragment(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let inCode = false;
  let codeLines: string[] = [];
  let listType: "ul" | "ol" | null = null;

  const closeList = () => {
    if (listType) {
      blocks.push(`</${listType}>`);
      listType = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.trim().startsWith("```")) {
      closeList();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        blocks.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        inCode = false;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      closeList();
      blocks.push("<hr />");
      continue;
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      closeList();
      const lvl = hMatch[1].length;
      blocks.push(`<h${lvl}>${renderInlineMarkdown(hMatch[2])}</h${lvl}>`);
      continue;
    }

    // Blockquote
    if (trimmed.startsWith("> ")) {
      closeList();
      blocks.push(`<blockquote><p>${renderInlineMarkdown(trimmed.slice(2))}</p></blockquote>`);
      continue;
    }

    // Unordered list
    const ulMatch = trimmed.match(/^[-*+]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== "ul") {
        closeList();
        listType = "ul";
        blocks.push("<ul>");
      }
      blocks.push(`<li>${renderInlineMarkdown(ulMatch[1])}</li>`);
      continue;
    }

    // Ordered list
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType !== "ol") {
        closeList();
        listType = "ol";
        blocks.push("<ol>");
      }
      blocks.push(`<li>${renderInlineMarkdown(olMatch[1])}</li>`);
      continue;
    }

    closeList();
    blocks.push(`<p>${renderInlineMarkdown(trimmed)}</p>`);
  }

  closeList();
  if (inCode && codeLines.length > 0) {
    blocks.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  }

  return blocks.join("\n");
}

export function markdownToStyledHtml(md: string, title = "BozkırEdu Belge"): string {
  const body = markdownToHtmlFragment(md);
  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #111; background: #fff; max-width: 72ch; margin: 2.5rem auto; padding: 0 1.25rem; line-height: 1.65; }
    h1, h2, h3 { line-height: 1.25; letter-spacing: -0.02em; margin-top: 1.8em; }
    h1 { border-bottom: 2px solid #111; padding-bottom: 0.35em; }
    code { font-family: ui-monospace, Consolas, monospace; background: #f3f3f3; padding: 0.15em 0.35em; border-radius: 4px; font-size: 0.9em; }
    pre { background: #111; color: #f5f5f5; padding: 1rem 1.25rem; border-radius: 8px; overflow-x: auto; }
    pre code { background: transparent; padding: 0; color: inherit; }
    blockquote { margin: 1.25rem 0; padding: 0.25rem 1rem; border-left: 3px solid #111; background: #f7f7f7; }
    hr { border: 0; border-top: 1px solid #d4d4d4; margin: 2rem 0; }
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

export function htmlToMarkdown(html: string): string {
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let src = (bodyMatch ? bodyMatch[1] : html)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");

  src = src.replace(/<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_m, c) =>
    `\n\`\`\`\n${unescapeHtml(c.trim())}\n\`\`\`\n`
  );
  for (let lvl = 1; lvl <= 6; lvl++) {
    const hashes = "#".repeat(lvl);
    src = src.replace(
      new RegExp(`<h${lvl}[^>]*>([\\s\\S]*?)<\\/h${lvl}>`, "gi"),
      (_m, c) => `\n${hashes} ${unescapeHtml(c.replace(/<[^>]+>/g, "").trim())}\n`
    );
  }
  src = src.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, c) =>
    `\n> ${unescapeHtml(c.replace(/<[^>]+>/g, "").trim())}\n`
  );
  src = src.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, c) =>
    `- ${unescapeHtml(c.replace(/<[^>]+>/g, "").trim())}\n`
  );
  src = src.replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)");
  src = src.replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, "**$1**");
  src = src.replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, "*$1*");
  src = src.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`");
  src = src.replace(/<hr\s*\/?>/gi, "\n---\n");
  src = src.replace(/<br\s*\/?>/gi, "\n");
  src = src.replace(/<\/p>/gi, "\n\n");
  src = src.replace(/<[^>]+>/g, "");
  return unescapeHtml(src).replace(/\n{3,}/g, "\n\n").trim();
}

export function markdownOrHtmlToPlainText(input: string): string {
  const isHtml = /<\/?(?:p|div|h[1-6]|html|body|ul|ol|li|table)\b/i.test(input);
  const md = isHtml ? htmlToMarkdown(input) : input;
  return md
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```[^\n]*\n?|\n?```/g, ""))
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/(\*\*|__|\*|_|~~|`)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
