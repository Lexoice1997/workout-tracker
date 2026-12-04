import type { Dictionary } from '../../dictionary';
import { core } from './core';
import { health } from './health';
import { programs } from './programs';
import { training } from './training';

export const kaa: Dictionary = { ...core, ...training, ...programs, ...health };
