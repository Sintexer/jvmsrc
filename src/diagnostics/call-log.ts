import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { ensureLogTree, resolveGlobalLogRoot } from './log-root.js';
import { appendNdjsonLine } from './rolling-log.js';
import { SESSION_ID as sessionId } from './session.js';
import { sanitizeDiagnosticInput } from './sanitize-input.js';

export const CALL_LOG_FILE_NAME = 'calls.log';

/** Opt-in MCP call log (`JVMSRC_CALL_LOG=1`); used to measure first-call success and top error codes. */
export function isCallLogEnabled(): boolean {
  const raw = process.env.JVMSRC_CALL_LOG?.trim().toLowerCase();
  return raw === '1' || raw === 'true';
}

export type CallLogRecord = {
  timestamp: string;
  sessionId: string;
  seq: number;
  firstCallOfSession: boolean;
  tool: string;
  input: Record<string, unknown>;
  durationMs: number;
  isError: boolean;
  errorCategory: string | null;
  code: string | null;
  textChars: number;
  /** Size of the JSON payload when the result carries one (full mode); 0 for compact text. */
  structuredChars: number;
  /** False for a not-found / empty result; null for errors. */
  found: boolean | null;
  /** `get_class_source` returned a method outline instead of the body. */
  outlineOnly: boolean;
  /** Source body was cut to the output cap. */
  truncated: boolean;
};

let nextSeq = 0;

function str(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

type ToolResultSummary = Pick<
  CallLogRecord,
  'isError' | 'errorCategory' | 'code' | 'textChars' | 'structuredChars' | 'found' | 'outlineOnly' | 'truncated'
>;

export function summarizeToolResult(result: CallToolResult | undefined): ToolResultSummary {
  if (!result) {
    return {
      isError: true,
      errorCategory: null,
      code: 'THROWN',
      textChars: 0,
      structuredChars: 0,
      found: null,
      outlineOnly: false,
      truncated: false,
    };
  }
  const structured = (result.structuredContent ?? {}) as Record<string, unknown>;
  const text = (result.content ?? []).map((c) => (c.type === 'text' ? c.text : '')).join('\n');
  const textChars = (result.content ?? []).reduce((n, c) => n + (c.type === 'text' ? c.text.length : 0), 0);
  const isError = Boolean(result.isError);
  // Compact results have no JSON payload: read the same facts from their text markers.
  const found = isError
    ? null
    : typeof structured.found === 'boolean'
      ? structured.found
      : !/^found: false$/m.test(text);
  return {
    isError,
    errorCategory: str((result as Record<string, unknown>).errorCategory) ?? str(structured.errorCategory),
    code: str(structured.code),
    textChars,
    structuredChars: result.structuredContent === undefined ? 0 : JSON.stringify(result.structuredContent).length,
    found,
    outlineOnly: structured.outlineOnly === true || text.includes('// jvmsrc outline of '),
    truncated:
      structured.outputTruncated === true ||
      text.includes('(source truncated from ') ||
      text.includes('jvmsrc: output truncated'),
  };
}

function writeRecord(record: CallLogRecord): void {
  const root = resolveGlobalLogRoot();
  if (!root.ok) {
    return;
  }
  try {
    ensureLogTree(root.path);
    appendNdjsonLine(root.path, JSON.stringify(record), CALL_LOG_FILE_NAME);
  } catch {
    /* logging must never affect tool results */
  }
}

/** Wraps an MCP tool callback; a no-op passthrough unless `JVMSRC_CALL_LOG` is set. Never throws on its own. */
export function withCallLog<A, R extends CallToolResult>(
  tool: string,
  handler: (args: A, extra: never) => Promise<R> | R,
): (args: A, extra: never) => Promise<R> {
  return async (args, extra) => {
    if (!isCallLogEnabled()) {
      return handler(args, extra);
    }
    const seq = nextSeq++;
    const started = Date.now();
    let result: R | undefined;
    try {
      result = await handler(args, extra);
      return result;
    } finally {
      writeRecord({
        timestamp: new Date().toISOString(),
        sessionId,
        seq,
        firstCallOfSession: seq === 0,
        tool,
        input: sanitizeDiagnosticInput(args as Record<string, unknown>),
        durationMs: Date.now() - started,
        ...summarizeToolResult(result),
      });
    }
  };
}
