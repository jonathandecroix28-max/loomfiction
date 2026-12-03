import { useCallback, useEffect, useState } from 'react';
import { EXPORT_FORMATS, type ExportFormat } from '../../services/exportService';

const STORAGE_KEY = 'loomfiction-export-prefs';

export interface ExportPrefs {
  format: ExportFormat;
  titlePage: boolean;
  chapterNumbers: boolean;
  spacedParagraphs: boolean;
}

const DEFAULTS: ExportPrefs = { format: 'docx', titlePage: true, chapterNumbers: true, spacedParagraphs: true };

function read(): ExportPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<ExportPrefs>;
    const validFormat = EXPORT_FORMATS.some((item) => item.key === parsed.format);
    return {
      format: validFormat ? (parsed.format as ExportFormat) : DEFAULTS.format,
      titlePage: typeof parsed.titlePage === 'boolean' ? parsed.titlePage : DEFAULTS.titlePage,
      chapterNumbers: typeof parsed.chapterNumbers === 'boolean' ? parsed.chapterNumbers : DEFAULTS.chapterNumbers,
      spacedParagraphs: typeof parsed.spacedParagraphs === 'boolean' ? parsed.spacedParagraphs : DEFAULTS.spacedParagraphs,
    };
  } catch {
    return DEFAULTS;
  }
}

export function useExportPrefs() {
  const [prefs, setPrefs] = useState<ExportPrefs>(read);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* stockage indisponible : les préférences restent valables pour cette visite */
    }
  }, [prefs]);

  const setPref = useCallback(<K extends keyof ExportPrefs>(key: K, value: ExportPrefs[K]) => {
    setPrefs((current) => ({ ...current, [key]: value }));
  }, []);

  return [prefs, setPref] as const;
}