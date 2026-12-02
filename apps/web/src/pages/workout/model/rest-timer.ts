// apps/web/src/pages/workout/model/rest-timer.ts — таймер отдыха между подходами.
// Считает от момента окончания (endsAt), а не тиками: свернул приложение — вернулся, а время верное.
import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { hapticNotification } from '@web/shared/lib/telegram';

export interface RestRun {
  readonly endsAt: number;      // ms epoch
  readonly durationSec: number; // для кольца и «из 3:00»
  readonly slotId: string;
  readonly name: string;        // «после подхода · жим лёжа»
}

const KEY = 'rest-timer'; // sessionStorage: ушёл с тренировки и вернулся — таймер на месте
const MIN_SEC = 5;
const MAX_SEC = 600;
const FINISHED_SHOW_MS = 60_000; // «Пора!» висит минуту, потом плашка снова «Отдых»
const LATE_VIBRATE_MS = 5_000;   // вернулся в приложение через полчаса — вибрировать уже незачем

function restore(): RestRun | null {
  try {
    const run = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as RestRun | null;
    return run && typeof run.endsAt === 'number' && run.endsAt > Date.now() ? run : null;
  } catch {
    return null;
  }
}

@Injectable() // на экран тренировки
export class RestTimer {
  private readonly now = signal(Date.now());
  readonly run = signal<RestRun | null>(restore());
  /** Отдых кончился: плашка «Пора!» */
  readonly finished = signal(false);
  /** Вибрировать в конце (из настроек) */
  vibrate = true;

  readonly remainingSec = computed(() => {
    const r = this.run();
    return r ? Math.max(0, Math.ceil((r.endsAt - this.now()) / 1000)) : 0;
  });
  readonly running = computed(() => this.run() !== null);
  /** Доля оставшегося времени: 1 → 0 */
  readonly left = computed(() => {
    const r = this.run();
    return r ? Math.min(1, Math.max(0, (r.endsAt - this.now()) / (r.durationSec * 1000))) : 0;
  });

  private finishedTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // тикаем только пока идёт отдых
    effect((onCleanup) => {
      if (!this.running()) return;
      const id = setInterval(() => this.tick(), 250);
      onCleanup(() => clearInterval(id));
    });
    const onVisible = () => document.visibilityState === 'visible' && this.tick();
    document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisible);
      clearTimeout(this.finishedTimer);
    });
  }

  start(sec: number, slotId: string, name: string): void {
    if (sec <= 0) return;
    const durationSec = Math.min(MAX_SEC, Math.max(MIN_SEC, sec));
    this.set({ endsAt: Date.now() + durationSec * 1000, durationSec, slotId, name });
    this.finished.set(false);
  }

  /** ±15 с: меньше 5 секунд не остаётся */
  add(deltaSec: number): void {
    const r = this.run();
    if (!r) return;
    const now = Date.now();
    const endsAt = Math.max(now + MIN_SEC * 1000, r.endsAt + deltaSec * 1000);
    const durationSec = Math.min(MAX_SEC, Math.max(MIN_SEC, r.durationSec + deltaSec));
    this.set({ ...r, endsAt, durationSec });
  }

  skip(): void {
    this.set(null);
    this.finished.set(false);
  }

  /** Увидел «Пора!» — убрать */
  dismiss(): void {
    this.finished.set(false);
  }

  private set(run: RestRun | null): void {
    this.run.set(run);
    this.now.set(Date.now());
    try {
      if (run) sessionStorage.setItem(KEY, JSON.stringify(run));
      else sessionStorage.removeItem(KEY);
    } catch {
      /* без хранилища таймер просто не переживёт перезагрузку */
    }
  }

  private tick(): void {
    const now = Date.now();
    this.now.set(now);
    const r = this.run();
    if (!r || now < r.endsAt) return;
    this.set(null);
    this.finished.set(true);
    if (this.vibrate && now - r.endsAt < LATE_VIBRATE_MS) hapticNotification();
    clearTimeout(this.finishedTimer);
    this.finishedTimer = setTimeout(() => this.finished.set(false), FINISHED_SHOW_MS);
  }
}
