import { AddressNotice } from '../../../../src/web/components/notice/notice.tsx';
import { Island } from '../island.tsx';
import type { TrialProps } from './trial.island.tsx';

export type MapTrialProps = TrialProps & { notices: string[] };

export const MapTrialPage = ({ notices, ...props }: MapTrialProps) => (
  <>
    <h1>Map for tests</h1>
    <AddressNotice notices={notices} />
    <Island of="map-trial/trial" when="now" props={props} />
  </>
);
