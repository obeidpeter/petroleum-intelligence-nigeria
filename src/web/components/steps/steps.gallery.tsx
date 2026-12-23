import type { GalleryEntry } from '../../gallery/gallery.tsx';
import { Amount, AmountTotal } from '../amount/amount.tsx';
import { LinkButton } from '../button/button.tsx';
import { Steps } from './steps.tsx';

const fees = {
  name: 'NMDPRA fees 2024',
  url: 'https://alps.blob.core.windows.net/nmdprawebsite/Regulation/Upload-5922fdab-fb0e-4ed5-aef2-d263d3dcd1c1.pdf',
};

export default {
  title: 'Amounts and steps',
  about:
    'Naira and dollars are never added together. A cost without an amount says why, and a sum says what it leaves out.',
  examples: [
    {
      name: 'Amounts',
      content: (
        <p class="gallery-marks">
          <Amount amount={{ currency: 'NGN', low: 20000, high: 20000 }} />
          <Amount amount={{ currency: 'NGN', low: 2_000_000, high: 5_000_000 }} />
          <Amount amount={{ currency: 'USD', low: 10500, high: 10500 }} />
          <Amount amount="quote" />
          <Amount amount="not-found" />
          <Amount amount="local" />
          <Amount amount="depends" />
        </p>
      ),
    },
    {
      name: 'Sums',
      content: (
        <div class="flow">
          <p>
            <AmountTotal
              totals={[
                { currency: 'NGN', low: 270000, high: 350000 },
                { currency: 'USD', low: 500, high: 500 },
              ]}
              withoutAmount={3}
            />
          </p>
          <p>
            <AmountTotal
              totals={[{ currency: 'NGN', low: 41000, high: 41000 }]}
              withoutAmount={1}
            />
          </p>
          <p>
            <AmountTotal totals={[]} withoutAmount={4} />
          </p>
        </div>
      ),
    },
    {
      name: 'The steps of a route',
      content: (
        <Steps
          steps={[
            {
              id: 'step-company',
              title: 'Company registration',
              authority: 'CAC',
              text: 'Reserve a name, then register the company.',
              fees: [
                {
                  label: 'for each ₦1,000,000 of share capital',
                  amount: { currency: 'NGN', low: 10_000, high: 10_000 },
                },
              ],
              sources: [
                {
                  name: 'CAC schedule of fees',
                  url: 'https://news.cac.gov.ng/wp-content/uploads/2025/06/New-Schedule-of-Fees-29th-May-2025.pdf#page=3',
                  locator: 'Companies, items 1 and 4, page B625',
                },
              ],
              action: (
                <LinkButton href="https://cac.gov.ng/services/company-registration">
                  Register at CAC
                </LinkButton>
              ),
            },
            {
              id: 'step-test',
              title: 'Pressure test and tank burial authorisations',
              authority: 'NMDPRA',
              text: 'The tank is pressure tested before use. A buried tank also needs a burial authorisation, and the regulations penalise burying a tank that has not been tested.',
              fees: [
                {
                  label: 'pressure test',
                  amount: { currency: 'NGN', low: 150_000, high: 150_000 },
                },
                { label: 'the test itself', amount: 'quote' },
              ],
              sources: [
                { ...fees, locator: 'Second Schedule, Table 16, items 3 and 6, page B877' },
              ],
            },
            {
              id: 'step-training',
              title: 'Minimum industry safety training for staff',
              authority: 'NMDPRA, through its approved training centres',
              text: 'The Safety Regulations require training at a centre that NMDPRA has approved.',
              validity: 'Generally two years. It can differ by module.',
              fees: [{ amount: 'not-found' }],
              sources: [
                {
                  name: 'NMDPRA, MISTDO portal',
                  url: 'https://mistdo.nmdpra.gov.ng/',
                  locator: 'General information and questions',
                },
              ],
            },
            {
              id: 'step-local',
              title: 'Planning permit',
              authority: 'State planning authority',
              text: 'The local rules differ by state and are not covered here.',
              fees: [{ amount: 'local' }],
              sources: [],
            },
          ]}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
