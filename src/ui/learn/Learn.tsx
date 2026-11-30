// Learning mode (feedback round 1): (i) badges with speech-bubble explanations, and a guided tour
// that dims the page and steps through the tool with Back / Next.
import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { LEARN, TOUR, type LearnEntry } from './content';

interface LearnApi {
  on: boolean;
  show: (id: string, el: HTMLElement) => void;
  hide: () => void;
}
const Ctx = createContext<LearnApi>({ on: false, show: () => {}, hide: () => {} });

function Bubble({ e }: { e: LearnEntry }) {
  return (
    <>
      <b>{e.title}</b>
      <p class="learn-what">{e.what}</p>
      <p>{e.physics}</p>
      {e.read && <p class="learn-read">Further reading: {e.read}</p>}
    </>
  );
}

export function LearnProvider({ on, children }: { on: boolean; children: ComponentChildren }) {
  const [pop, setPop] = useState<{ id: string; rect: DOMRect } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const api: LearnApi = {
    on,
    show: (id, el) => {
      window.clearTimeout(timer.current);
      setPop({ id, rect: el.getBoundingClientRect() });
    },
    hide: () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setPop(null), 180);
    },
  };
  useEffect(() => {
    if (!on) setPop(null);
  }, [on]);
  const e = pop ? LEARN[pop.id] : undefined;
  let style: Record<string, string> = {};
  if (pop) {
    const w = 340;
    const left = Math.min(Math.max(8, pop.rect.left - 20), window.innerWidth - w - 8);
    const below = pop.rect.bottom + 10 + 220 < window.innerHeight;
    style = below ? { left: `${left}px`, top: `${pop.rect.bottom + 10}px`, width: `${w}px` } : { left: `${left}px`, bottom: `${window.innerHeight - pop.rect.top + 10}px`, width: `${w}px` };
  }
  return (
    <Ctx.Provider value={api}>
      {children}
      {pop && e && (
        <div class="learn-pop" style={style} role="tooltip" onMouseEnter={() => window.clearTimeout(timer.current)} onMouseLeave={api.hide}>
          <Bubble e={e} />
        </div>
      )}
    </Ctx.Provider>
  );
}

/** (i) badge: shown only in learning mode and only when there is an explanation for the id. */
export function Info({ id }: { id: string }) {
  const api = useContext(Ctx);
  if (!api.on || !LEARN[id]) return null;
  return (
    <span
      class="info"
      role="button"
      tabIndex={0}
      aria-label={`Explain: ${LEARN[id]!.title}`}
      onMouseEnter={(ev) => api.show(id, ev.currentTarget as HTMLElement)}
      onMouseLeave={api.hide}
      onFocus={(ev) => api.show(id, ev.currentTarget as HTMLElement)}
      onBlur={api.hide}
      onClick={(ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        api.show(id, ev.currentTarget as HTMLElement);
      }}
    >
      i
    </span>
  );
}

/** Longer explanation under a warning: always available (not only in learning mode). */
export function Explain({ id }: { id: string }) {
  const e = LEARN[id];
  if (!e) return null;
  return (
    <details class="explain">
      <summary>what does this mean?</summary>
      <p>{e.physics}</p>
      {e.read && <p class="learn-read">Further reading: {e.read}</p>}
    </details>
  );
}

/** Guided tour: dims the page, spotlights one element at a time, Back / Next / Skip. */
export function Tour({ onClose, setTab }: { onClose: () => void; setTab: (t: string) => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = TOUR[i]!;
  const e = LEARN[step.id];
  useLayoutEffect(() => {
    if (step.tab) setTab(step.tab);
    const find = () => {
      const el = document.querySelector<HTMLElement>(`[data-learn="${step.target}"]`);
      if (el) el.scrollIntoView({ block: 'nearest' });
      setRect(el ? el.getBoundingClientRect() : null);
    };
    const t = window.setTimeout(find, 60);
    window.addEventListener('resize', find);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', find);
    };
  }, [i]);
  useEffect(() => {
    const k = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
      if (ev.key === 'ArrowRight') setI((x) => Math.min(TOUR.length - 1, x + 1));
      if (ev.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const pad = 6;
  const w = 360;
  const box = rect ? { left: rect.left - pad, top: rect.top - pad, width: rect.width + 2 * pad, height: rect.height + 2 * pad } : null;
  let bubble: Record<string, string> = { left: '50%', top: '30%', transform: 'translateX(-50%)', width: `${w}px` };
  if (box) {
    const left = Math.min(Math.max(10, box.left), window.innerWidth - w - 10);
    if (box.top + box.height + 240 < window.innerHeight) bubble = { left: `${left}px`, top: `${box.top + box.height + 12}px`, width: `${w}px` };
    else if (box.left + box.width + w + 20 < window.innerWidth) bubble = { left: `${box.left + box.width + 12}px`, top: `${Math.max(10, box.top)}px`, width: `${w}px` };
    else bubble = { left: `${left}px`, bottom: `${window.innerHeight - box.top + 12}px`, width: `${w}px` };
  }
  return (
    <div class="tour" role="dialog" aria-label="Guided tour">
      {box ? (
        <div class="tour-spot" style={{ left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` }} />
      ) : (
        <div class="tour-dim" />
      )}
      <div class="tour-bubble" style={bubble}>
        <div class="tour-count">
          Step {i + 1} of {TOUR.length}
        </div>
        {e && <Bubble e={e} />}
        <div class="tour-btns">
          <button class="small-btn" onClick={onClose}>Skip tour</button>
          <span style={{ flex: 1 }} />
          <button class="small-btn" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
          {i < TOUR.length - 1 ? (
            <button class="small-btn primary" onClick={() => setI(i + 1)}>Next</button>
          ) : (
            <button class="small-btn primary" onClick={onClose}>Finish</button>
          )}
        </div>
      </div>
    </div>
  );
}
