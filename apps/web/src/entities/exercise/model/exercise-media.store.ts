// apps/web/src/entities/exercise/model/exercise-media.store.ts — какие упражнения с фото: один запрос на сессию, общий для всех списков
import { inject, Injectable, signal } from '@angular/core';
import { ExerciseRepository } from '../api/exercise.repository';

@Injectable({ providedIn: 'root' })
export class ExerciseMediaStore {
  private readonly repo = inject(ExerciseRepository);
  private readonly map = signal<ReadonlyMap<string, string>>(new Map());
  private state: 'idle' | 'loading' | 'done' = 'idle';

  /** Фото нет или карта ещё грузится → null: миниатюра покажет букву, потом перерисуется */
  slug(exerciseId: string | null): string | null {
    this.ensure();
    return exerciseId ? (this.map().get(exerciseId) ?? null) : null;
  }

  /** Лениво: экраны без миниатюр запрос не делают */
  private ensure(): void {
    if (this.state !== 'idle') return;
    this.state = 'loading';
    this.repo.mediaSlugs().then(
      (m) => { this.map.set(m); this.state = 'done'; },
      () => { this.state = 'idle'; }, // сеть упала — буквы вместо фото, следующий экран попробует ещё раз
    );
  }
}
