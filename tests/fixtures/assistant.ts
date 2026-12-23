// The made-up data as the assistant sees it. Loading it takes a moment, so tests share it.
import type { Context, Span, SpanType } from '../../src/assistant/contract.ts';
import { contextFor, readAndTag } from '../../src/assistant/pipeline.ts';
import { spansOf } from '../../src/assistant/taggers/span.ts';
import { makeLargeSiteData } from './large.ts';

/** In this data, oil has figures from 2024-01 to 2026-10, and gas from 2021-01 to 2026-10. */
export const largeData = makeLargeSiteData();
export const today = '2026-12-23';
export const largeContext: Context = contextFor(largeData, today);

/** The spans of one type in a question about the large dataset. */
export const tagged = <Type extends SpanType>(
  text: string,
  type: Type,
  context = largeContext,
): Span<Type>[] => spansOf(readAndTag(text, context), type);
