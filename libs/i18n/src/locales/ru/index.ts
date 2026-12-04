// Русский словарь — эталон: ключи и тексты по умолчанию. Разделы по областям, чтобы файлы не росли бесконечно
import { core } from './core';
import { health } from './health';
import { programs } from './programs';
import { training } from './training';

export const ru = { ...core, ...training, ...programs, ...health };
