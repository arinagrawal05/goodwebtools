import { Component, lazy, Suspense, useEffect, useMemo, type ComponentType, type ReactNode } from 'react';
import { getToolById } from '@/registry/tools';
import type { Lang } from '@/i18n/config';
import ReportButton from '@/islands/report/ReportButton';
import ReportDialog from '@/islands/report/ReportDialog';
import { installGlobalCapture } from '@/services/report/breadcrumbs';
import { openReportDialog } from '@/services/report/reporter';
import { runHandoff } from '@/services/companion-handoff';
import { runUrlPrefill } from '@/services/agent/url-prefill';
import { ensureStatusElement } from '@/services/agent/agent-status';
import { registerPageTools } from '@/services/agent/webmcp';
import { clearPageFiles } from '@/services/agent/page-files';
import ExtensionPromo from '@/islands/ExtensionPromo';
import { track, setToolContext } from '@/lib/analytics';
import { takeEntryMethod } from '@/lib/analytics-auto';

interface ToolHostProps {
  toolId: string;
  /** Current locale — forwarded to tools that localize their own UI. */
  lang?: Lang;
}

interface BoundaryProps {
  children: ReactNode;
}

interface BoundaryState {
  error: Error | null;
}

/** Catches render/hydration errors in a tool so it never silently blanks out. */
class ToolErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Tool crashed:', error);
    track('Tool Error', { error_name: error.name, error_message: String(error.message).slice(0, 120) });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="space-y-2 border-2 border-border bg-red-400 p-4 text-black shadow-brutal-sm">
          <p className="font-bold uppercase">This tool hit an error</p>
          <pre className="overflow-auto whitespace-pre-wrap break-words text-sm">
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={() => openReportDialog({ error: this.state.error })}
            className="border-2 border-border bg-white px-3 py-1 text-sm font-bold text-black"
          >
            Report this crash
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Client-side dynamic loader for a tool island. Looks the tool up in the
 * registry and lazily imports its component via the registry `load()` fn, so
 * one route file serves every tool without hardcoding imports.
 */
export default function ToolHost({ toolId, lang }: ToolHostProps) {
  const tool = getToolById(toolId);

  useEffect(() => { installGlobalCapture(); }, []);
  // Analytics: which tool is open (carried on every later event) + how the visitor got here.
  useEffect(() => {
    if (!tool) return;
    setToolContext({ id: tool.id, name: tool.name, category: tool.category, status: tool.status });
    const q = new URLSearchParams(window.location.search);
    const entry = /#tt-handoff=/.test(window.location.hash) ? 'extension_handoff'
      : q.has('text') ? 'url_prefill'
      : q.get('utm_source') === 'extension' ? `extension:${q.get('utm_medium') || 'unknown'}`
      : takeEntryMethod(tool.id);
    track('Tool Opened', {
      tool_id: tool.id,
      tool_name: tool.name,
      tool_category: tool.category,
      tool_status: tool.status,
      entry_method: entry,
      needs_isolation: tool.needsIsolation || undefined,
    });
    return () => setToolContext(null);
  }, [tool]);
  // Data handed over by the Companion extension (right-click menu / launcher).
  useEffect(() => { void runHandoff(); }, []);
  // Agents: fill-in links (?text=…) and a status signal they can read.
  useEffect(() => { ensureStatusElement(); void runUrlPrefill(); }, []);
  // WebMCP: this tool's actions for browser AI agents (no-op where unsupported).
  useEffect(() => {
    const off = registerPageTools(toolId);
    return () => { off(); clearPageFiles(); };
  }, [toolId]);

  // `tool` is a stable registry reference derived from `toolId`, so keying on
  // both is equivalent to keying on `toolId` alone — and satisfies the linter.
  const LazyTool = useMemo(() => {
    if (!tool) return null;
    // Tools take no required props; a few read an optional `lang`.
    const started = performance.now();
    return lazy(() => tool.load().then((m) => {
      track('Tool Loaded', { tool_id: tool.id, tool_category: tool.category, load_ms: Math.round(performance.now() - started) });
      return m;
    })) as unknown as ComponentType<{ lang?: Lang }>;
  }, [toolId, tool]);

  if (!tool || !LazyTool) {
    return <div className="py-12 text-center text-muted-foreground">Tool not found.</div>;
  }

  return (
    <>
      {/* `contents` = no layout box; data-tt-tool scopes the delegated analytics listeners to this tool. */}
      <div className="contents" data-tt-tool={toolId}>
        <ToolErrorBoundary>
          <Suspense
            fallback={<div className="py-12 text-center text-muted-foreground">Loading tool…</div>}
          >
            <LazyTool lang={lang} />
          </Suspense>
        </ToolErrorBoundary>
      </div>
      <ExtensionPromo lang={lang} variant="tool" toolId={toolId} category={tool.category} />
      <div className="mt-6 flex justify-end">
        <ReportButton lang={lang} />
      </div>
      <ReportDialog lang={lang} toolId={toolId} />
    </>
  );
}
