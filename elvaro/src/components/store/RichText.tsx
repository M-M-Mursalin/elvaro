/** Tiny safe markup: blank line = paragraph, "## " = subheading, "- " = list. No raw HTML. */
export function RichText({ text }: { text: string }) {
  const blocks = String(text ?? "").replace(/\r/g, "").split(/\n\s*\n|\n(?=## )|(?<=^## .*)\n/m).filter((b) => b.trim());
  return (
    <div className="prose-el">
      {blocks.map((b, i) => {
        if (b.startsWith("## ")) return <h2 key={i}>{b.slice(3)}</h2>;
        const lines = b.split("\n");
        if (lines.every((l) => l.startsWith("- "))) return <ul key={i} className="mb-4 list-disc pl-5 leading-7">{lines.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul>;
        return <p key={i} className="whitespace-pre-line">{b}</p>;
      })}
    </div>
  );
}
