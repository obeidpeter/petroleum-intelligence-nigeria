/** Who decides in a case, and the page that says what each one does. For LegalNote. */
export const authorities = {
  nuprc: { label: 'NUPRC', to: 'guide/pia-commission' },
  nmdpra: { label: 'NMDPRA', to: 'guide/pia-authority' },
  minister: { label: 'the Minister', to: 'guide/pia-minister' },
  ncdmb: { label: 'NCDMB', to: 'glossary/ncdmb' },
  revenue: { label: 'the Nigeria Revenue Service', to: 'glossary/nigeria-revenue-service' },
} as const;
export type Authority = keyof typeof authorities;
