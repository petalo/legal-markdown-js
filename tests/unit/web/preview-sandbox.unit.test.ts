/**
 * F68: the playground preview renders user-supplied HTML in an iframe. The iframe must not
 * share the playground's origin, otherwise a script in the document can read the page storage
 * and modify `parent.document`.
 */
import { describe, it, expect, vi } from 'vitest';
import { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// The component imports shadcn wrappers through the web app's "@" alias, which the root vitest
// config does not define. Stub them: only the iframe the component renders matters here.
const passthrough = ({ children }: { children?: ReactNode }) => h('div', null, children);
vi.mock('@/components/ui/tabs', () => ({
  Tabs: passthrough,
  TabsContent: passthrough,
  TabsList: passthrough,
  TabsTrigger: passthrough,
}));
vi.mock('@/components/ui/button', () => ({ Button: passthrough }));
vi.mock('@/components/ui/skeleton', () => ({ Skeleton: passthrough }));
vi.mock('@/components/ui/tooltip', () => ({
  Tooltip: passthrough,
  TooltipContent: passthrough,
  TooltipTrigger: passthrough,
}));

describe('playground preview iframe', () => {
  it('sandboxes the document without allow-same-origin', async () => {
    const { PreviewPanel } = await import('../../../src/web/src/components/PreviewPanel.tsx');
    const html = renderToStaticMarkup(
      h(PreviewPanel, {
        result: { content: 'x', metadata: {} } as never,
        isProcessing: false,
        bodyHtml: '<img src=x onerror="parent.document.title=1">',
        formattedBody: '',
        fullDocument: '',
        activeTab: 'rendered',
        onTabChange: () => {},
        customCSS: '',
        onCopyHTML: () => {},
        onProcess: () => {},
      })
    );

    const sandbox = /<iframe[^>]*\ssandbox="([^"]*)"/.exec(html)?.[1];
    expect(sandbox, 'the preview iframe has a sandbox attribute').toBeDefined();
    expect(sandbox!.split(/\s+/)).not.toContain('allow-same-origin');
  });
});
