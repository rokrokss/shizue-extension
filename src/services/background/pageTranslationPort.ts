import { PORT_PAGE_TRANSLATION } from '@/config/constants';
import { whenBackgroundStateReady } from '@/entrypoints/background/states/ready';
import { getTranslationHandler } from '@/services/background/translationHandler';

const siteOfTab = (url: string | undefined) => (url ? new URL(url).hostname : undefined);

// A batch of a page's paragraphs arrives over its own port as `{texts, context}`, and its
// BatchTranslationResult goes back as one message. The page disconnects when it no longer wants
// the batch (translation turned off, the page closed or left), which stops the model's request.
export const pageTranslationPortListeners = () => {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== PORT_PAGE_TRANSLATION) return;
    const controller = new AbortController();
    port.onDisconnect.addListener(() => controller.abort());

    // Safari can deliver the first message twice (see sidepanel.ts).
    let answered = false;
    port.onMessage.addListener(async (msg) => {
      if (answered) return;
      answered = true;
      await whenBackgroundStateReady();
      const result = await getTranslationHandler().translateHtmlTextBatch(
        msg?.texts,
        msg?.context && { ...msg.context, tabSite: siteOfTab(port.sender?.tab?.url) },
        controller.signal
      );
      if (controller.signal.aborted) return;
      try {
        port.postMessage(result);
      } catch {
        // The page went away as the answer arrived.
      }
    });
  });
};
