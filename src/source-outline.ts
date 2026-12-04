import { collectKotlinMethodSpans } from './class-structure/kotlin/kotlin-method-spans.js';
import { collectMethodSourceSpans, type MethodSourceSpan } from './class-structure/parse-java-type-metadata.js';
import type { SourceLanguage } from './extractor/class-source-types.js';
import { lineCount } from './source-excerpt.js';

const MAX_SIGNATURE_LINES = 6;
const MAX_SIGNATURE_CHARS = 200;

function collectSpans(source: string, className: string, language: SourceLanguage): MethodSourceSpan[] {
  try {
    if (language === 'java') {
      return collectMethodSourceSpans(source, className) ?? [];
    }
    if (language === 'kotlin') {
      return collectKotlinMethodSpans(source, className) ?? [];
    }
  } catch {
    /* outline is best effort: fall back to the header only */
  }
  return [];
}

function lineStarts(source: string): number[] {
  const starts = [0];
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '\n') {
      starts.push(i + 1);
    }
  }
  return starts;
}

/** 1-based line containing `offset` (binary search over line start offsets). */
function lineOf(starts: number[], offset: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid]! <= offset) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo + 1;
}

/** Declaration text of a member: skips Javadoc, comments and annotation lines, stops before the body. */
function signatureOf(memberSource: string): string {
  const lines = memberSource.split('\n');
  let i = 0;
  let inBlockComment = false;
  for (; i < lines.length; i++) {
    const t = lines[i]!.trim();
    if (inBlockComment) {
      inBlockComment = !t.includes('*/');
      continue;
    }
    if (t.startsWith('/*')) {
      inBlockComment = !t.includes('*/');
      continue;
    }
    if (t === '' || t.startsWith('//') || t.startsWith('*') || t.startsWith('@')) {
      continue;
    }
    break;
  }
  let text = '';
  let depth = 0;
  for (let n = 0; i < lines.length && n < MAX_SIGNATURE_LINES; i++, n++) {
    text += (text === '' ? '' : ' ') + lines[i]!.trim();
    for (const c of lines[i]!) {
      if (c === '(') depth++;
      else if (c === ')') depth--;
    }
    if (depth <= 0 && /[{;=]|\)\s*$/.test(lines[i]!)) {
      break;
    }
  }
  const cut = text.search(/\s*[{;]/);
  const sig = (cut >= 0 ? text.slice(0, cut) : text).replace(/\s+/g, ' ').trim();
  return sig.length > MAX_SIGNATURE_CHARS ? `${sig.slice(0, MAX_SIGNATURE_CHARS)}…` : sig;
}

/**
 * Compact stand-in for a large source file: one line per method/constructor with its line range,
 * plus how to get bodies. Languages without method spans (Scala, Groovy) get the header only.
 */
export function buildSourceOutline(source: string, className: string, language: SourceLanguage): string {
  const header =
    `// jvmsrc outline of ${className}: ${source.length} chars, ${lineCount(source)} lines. Bodies omitted.\n` +
    `// Get bodies with methodNames (all overloads) or startLine/endLine, or the whole file with wholeFile: true.`;
  const spans = collectSpans(source, className, language);
  if (spans.length === 0) {
    return header + '\n';
  }
  const starts = lineStarts(source);
  const seen = new Set<number>();
  const rows: string[] = [];
  for (const span of [...spans].sort((a, b) => a.start - b.start)) {
    if (seen.has(span.start)) {
      continue;
    }
    seen.add(span.start);
    const from = lineOf(starts, span.start);
    const to = lineOf(starts, Math.max(span.start, span.end - 1));
    rows.push(`L${from}-${to}  ${signatureOf(source.slice(span.start, span.end))}`);
  }
  return `${header}\n${rows.join('\n')}\n`;
}
