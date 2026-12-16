import { Fragment, type ReactNode } from "react";

/**
 * Minimal inline markup used by the typed content modules:
 *   **bold**        -> <strong>
 *   `code`          -> <code>
 *   [label](href)   -> <a target="_blank" rel="noopener">
 *   {{slotName}}    -> React node from the optional `slots` map
 */
const TOKEN_PATTERN = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\{\{(\w+)\}\}/g;

export interface RichTextProps {
  text: string;
  slots?: Record<string, ReactNode>;
  className?: string;
}

export function RichText({ text, slots, className }: RichTextProps) {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;

  for (const match of text.matchAll(TOKEN_PATTERN)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      nodes.push(<Fragment key={key++}>{text.slice(lastIndex, index)}</Fragment>);
    }

    if (match[1] !== undefined) {
      nodes.push(<strong key={key++}>{match[1]}</strong>);
    } else if (match[2] !== undefined) {
      nodes.push(<code key={key++}>{match[2]}</code>);
    } else if (match[3] !== undefined && match[4] !== undefined) {
      nodes.push(
        <a key={key++} href={match[4]} target="_blank" rel="noopener">
          {match[3]}
        </a>,
      );
    } else if (match[5] !== undefined) {
      const slot = slots?.[match[5]];
      nodes.push(<Fragment key={key++}>{slot ?? match[0]}</Fragment>);
    }

    lastIndex = index + match[0].length;
  }

  if (lastIndex < text.length) {
    nodes.push(<Fragment key={key++}>{text.slice(lastIndex)}</Fragment>);
  }

  return <>{className ? <span className={className}>{nodes}</span> : nodes}</>;
}
