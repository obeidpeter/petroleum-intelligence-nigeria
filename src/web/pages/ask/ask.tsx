import { Island } from '../../components/island/island.tsx';
import type { ConversationProps } from './conversation.island.tsx';

export type AskProps = ConversationProps;

/** All of the page changes with the conversation, so all of it is one island. */
export const AskPage = (props: AskProps) => (
  <Island of="ask/conversation" when="now" props={props} />
);
