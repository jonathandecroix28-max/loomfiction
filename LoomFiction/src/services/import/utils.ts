export const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export const normalizeTitle = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();

export function countWordsInHtml(html: string): number {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
  return text ? text.split(/\s+/).length : 0;
}

let counter = 0;
export const nextId = (prefix: string) => `${prefix}-${(counter += 1)}`;