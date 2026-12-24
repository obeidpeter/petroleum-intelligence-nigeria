// Questions that several modules want, or that one of them would take for something else.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../src/assistant/index.ts';
import { realContext } from '../../fixtures/assistant.ts';

/** The intent that has to reply, and what stands in the first two lines. */
const questions: Record<string, [intent: string, first: RegExp]> = {
  // Words or figures.
  'What is the difference between crude oil and condensate?': ['glossary', /^Crude oil and cond/],
  'What is the difference between crude oil and condensate production?': ['series', /kb\/d/],
  'What is the difference between LPG and CNG?': ['glossary', /^LPG and CNG/],
  'What is the difference between an LPG and a CNG business?': ['route', /to start/],
  'What does condensate production mean?': ['glossary', /^Condensate/],
  'How much is an oil prospecting licence?': ['none', /No direct answer/],
  // A name of a body, a company or a grade.
  'Is NMDPRA a government agency?': ['glossary', /Regulatory Authority/],
  'Is NNPC a company?': ['glossary', /^NNPC Limited/],
  'Is NNPC a private company?': ['content', /^The Government owns all shares/],
  'What is Bonny Light?': ['glossary', /^Bonny Light/],
  'How much is Bonny Light?': ['series', /^Bonny Light crude oil price/],
  'How much does a barrel of oil cost?': ['series', /^Bonny Light crude oil price/],
  'How much royalty is on a barrel of oil?': ['content', /royalt/],
  // The regulators or a business route.
  'What security deposit does the filling station route need?': ['route', /nothing here about/],
  'What does NMDPRA do?': ['regulator', /NMDPRA|Regulatory Authority/],
  'How long does a licence to operate last?': ['route', /^For which business/],
  'How long does a licence last?': ['content', /^How long licences and leases last/],
  // A figure or something else that has the same words.
  'When is the next deadline for a gas flaring report?': ['content', /flaring report to NUPRC/],
  'How much gas goes to power stations?': ['series', /^Gas to power plants/],
  'How much gas do power plants get?': ['series', /^Gas to power plants/],
  // Two questions in one message.
  'What was oil production in March, and can I export it?': ['series', /March 2026/],
  'In Rivers, what was oil production in March?': ['none', /not output by state/],
  'How much was crude in June 2026, and how much was condensate by Shell?': [
    'none',
    /No answer was found/,
  ],
};

for (const [question, [intent, first]] of Object.entries(questions))
  test(question, () => {
    const { data, now } = realContext;
    const { query, title, interpretation } = answer(data, question, { now });
    assert.deepEqual(
      { intent: query.intent, first: first.test(`${title}\n${interpretation}`) },
      { intent, first: true },
      `${title}\n${interpretation}`,
    );
  });
