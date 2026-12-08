/** Champs de formulaire : 16px sur mobile (évite le zoom iOS), compacts dès 640px. */
export const FIELD =
  'w-full min-w-0 rounded-xl border border-amber-900/40 bg-neutral-900 px-3 py-2 font-serif text-base text-amber-100 placeholder:text-amber-200/35 focus:border-amber-500 focus:outline-none sm:py-1.5 sm:text-xs';

export const FIELD_INNER =
  'w-full min-w-0 rounded-lg border border-amber-900/30 bg-neutral-950 px-3 py-2 font-serif text-base text-amber-100 placeholder:text-amber-200/30 focus:border-amber-500 focus:outline-none sm:text-xs';

export const CARD = 'space-y-2 rounded-2xl border border-amber-900/30 bg-neutral-900/70 p-3';

export const SCROLL_AREA =
  'min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(0.75rem,env(safe-area-inset-bottom))]';

/** Trame et chaîne très discrètes : donne un fond « tissu » sans image ni CSS externe. */
export const LOOM_WEAVE =
  '[background-image:repeating-linear-gradient(90deg,rgba(251,191,36,0.035)_0_1px,transparent_1px_7px),repeating-linear-gradient(0deg,rgba(251,191,36,0.03)_0_1px,transparent_1px_7px)]';