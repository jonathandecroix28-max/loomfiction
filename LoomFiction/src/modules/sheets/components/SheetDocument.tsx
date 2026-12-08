import DOMPurify from 'dompurify';
import type { CategoryResponse } from '../../../types/category';
import type { IdeaResponse } from '../../../types/idea';
import type { SheetResponse } from '../../../types/sheet';

interface SheetDocumentProps {
  sheet: SheetResponse;
  category: CategoryResponse | null;
  cards: IdeaResponse[];
}

const sanitizeDescription = (html: string) =>
  DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['data-type', 'data-id', 'data-label'],
  });

export function SheetDocument({ sheet, category, cards }: SheetDocumentProps) {
  const completedCards = cards.filter((card) => card.description?.trim());
  const accent = category?.color || '#d97706';

  return (
    <article
      className="
        sheet-document mx-auto max-w-4xl
        overflow-hidden rounded-r-2xl rounded-l-md
        border border-amber-900/25 border-l-4
        bg-neutral-950 text-neutral-100
        shadow-xl
        print:max-w-none print:overflow-visible
        print:rounded-none print:border-0
        print:bg-white print:text-neutral-900
        print:shadow-none
      "
      style={{ borderLeftColor: accent }}
    >
      <header
        className="
          relative border-b border-amber-900/30
          bg-gradient-to-br from-neutral-900 to-neutral-950
          px-7 py-10 text-center
          sm:px-12 sm:py-14
          print:border-b-2 print:border-neutral-800
          print:bg-white print:px-0 print:py-6
        "
      >
        <p
          className="
            mb-4 font-mono text-xs font-semibold uppercase
            tracking-[0.3em] text-amber-500
            print:text-neutral-500
          "
        >
          LoomFiction · Étoffe de référence
        </p>

        <h1
          className="
            font-serif text-3xl font-bold leading-tight
            text-amber-100 sm:text-5xl
            print:text-4xl print:text-neutral-900
          "
        >
          {sheet.name}
        </h1>

        {category && (
          <div className="mt-5 flex justify-center">
            <span
              className="
                rounded-full border px-4 py-1.5
                text-sm font-medium
                print:border-neutral-300 print:text-neutral-700
              "
              style={{
                borderColor: category.color,
                color: category.color,
              }}
            >
              Fil · {category.name}
            </span>
          </div>
        )}

        <p className="mt-5 font-mono text-xs text-amber-200/55 print:text-neutral-500">
          {completedCards.length} {completedCards.length > 1 ? 'duites tissées' : 'duite tissée'}
        </p>
      </header>

      <div
        className="
          relative space-y-5 p-6 sm:p-10
          print:space-y-0 print:px-0 print:py-5
        "
      >
        {completedCards.length === 0 ? (
          <p className="py-8 text-center font-serif italic text-amber-200/45 print:hidden">
            Aucune duite tissée pour le moment.
          </p>
        ) : (
          completedCards.map((card, index) => (
            <section
              key={card.id}
              className="
                sheet-characteristic
                break-inside-avoid
                rounded-r-xl rounded-l-md border border-amber-900/20 border-l-2
                bg-neutral-900/60 p-5
                print:rounded-none print:border-0
                print:border-b print:border-neutral-200
                print:bg-white print:px-0 print:py-5
              "
              style={{ borderLeftColor: accent }}
            >
              <div className="mb-3 flex items-baseline gap-3">
                <span
                  className="
                    shrink-0 rounded-md border border-amber-800/35
                    bg-amber-700/15 px-2 py-0.5 font-mono text-[11px] font-bold
                    text-amber-400
                    print:bg-neutral-100 print:text-neutral-600
                  "
                >
                  TRAME {String(index + 1).padStart(2, '0')}
                </span>

                <h2
                  className="
                    font-serif text-xl font-bold leading-snug
                    text-amber-200
                    print:text-lg print:text-neutral-900
                  "
                >
                  {card.name}
                </h2>
              </div>

              <div
                className="
                  sheet-rich-content min-w-0 break-words pl-2
                  font-serif text-[15px] leading-7 text-amber-200/80
                  [&_p]:mb-2 [&_p:last-child]:mb-0
                  [&_strong]:font-bold [&_em]:italic
                  [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6
                  [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6
                  [&_a]:text-amber-300 [&_a]:underline
                  [&_.mention-item]:font-semibold
                  [&_.mention-item]:text-amber-300
                  [&_.mention-item]:underline
                  sm:pl-6
                  print:text-[11pt]
                  print:leading-relaxed print:text-neutral-800
                "
                dangerouslySetInnerHTML={{
                  __html: sanitizeDescription(card.description ?? ''),
                }}
              />
            </section>
          ))
        )}
      </div>

      <footer
        className="
          flex items-center justify-between
          border-t border-amber-900/25 px-6 py-4
          font-mono text-xs text-amber-200/50
          print:mt-4 print:border-neutral-200
          print:px-0 print:py-3
        "
      >
        <span>LOOMFICTION · MÉTIER À TISSER</span>
        <span>FEUILLET DE TRAVAIL</span>
      </footer>
    </article>
  );
}

export default SheetDocument;