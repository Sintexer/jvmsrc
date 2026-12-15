#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import { startMcpServer } from './mcp-server.js';

export { createMcpServer, startMcpServer } from './mcp-server.js';

/** True when this file is the process entry (`bun run dev:mcp`, `node dist/mcp.js`). */
function isDirectExecution(): boolean {
  const main = (import.meta as ImportMeta & { main?: boolean }).main;
  if (typeof main === 'boolean') {
    return main;
  }
  const entry = process.argv[1];
  if (entry === undefined || entry.length === 0) {
    return false;
  }
  try {
    return import.meta.url === pathToFileURL(entry).href;
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  await startMcpServer();
}
