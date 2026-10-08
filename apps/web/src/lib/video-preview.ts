const urls = new Map<string, string>();

export function rememberLocalVideo(messageId: string, url: string) {
  urls.set(messageId, url);
}

export function localVideoUrl(messageId: string): string | null {
  return urls.get(messageId) ?? null;
}
