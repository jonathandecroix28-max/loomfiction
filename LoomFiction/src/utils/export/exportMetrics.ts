const WORDS_PER_MINUTE = 230; 
const WORDS_PER_PAGE = 250; 

export function readingTime(words: number): string {
  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, '0')}`;
}

export function estimatePages(words: number): number {
  return Math.max(1, Math.round(words / WORDS_PER_PAGE));
}