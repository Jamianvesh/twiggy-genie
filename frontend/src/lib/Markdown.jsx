import React from "react";

// Genie replies use a tiny subset of Markdown: **bold**, "• " bullets, paragraphs.
function inline(text) {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, i) =>
      part.startsWith("**") ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : (
        part
      ),
    );
}

export default function Markdown({ text }) {
  const blocks = [];
  for (const line of text.split("\n")) {
    const bullet = line.startsWith("• ");
    const last = blocks.at(-1);
    if (bullet && last?.type === "ul") last.lines.push(line.slice(2));
    else if (bullet) blocks.push({ type: "ul", lines: [line.slice(2)] });
    else if (line.trim()) blocks.push({ type: "p", lines: [line] });
  }
  return blocks.map((block, i) =>
    block.type === "ul" ? (
      <ul key={i}>
        {block.lines.map((line, j) => (
          <li key={j}>{inline(line)}</li>
        ))}
      </ul>
    ) : (
      <p key={i}>{inline(block.lines[0])}</p>
    ),
  );
}
