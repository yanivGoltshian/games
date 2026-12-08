import type { GameKey } from '../content/games';
import type { ArtProps } from './a11y';
import {
  CountingPortalArt,
  ConnectDotsPortalArt,
  ListeningPortalArt,
  MemoryPortalArt,
  NumberPairsPortalArt,
  PuzzlePortalArt,
  SillyAlienPortalArt,
  SortingPortalArt,
  WordGardenPortalArt,
} from './portals';

export const PORTAL_ART: Record<GameKey, (props: ArtProps) => React.JSX.Element> = {
  listening: ListeningPortalArt,
  counting: CountingPortalArt,
  sorting: SortingPortalArt,
  puzzle: PuzzlePortalArt,
  memory: MemoryPortalArt,
  numberPairs: NumberPairsPortalArt,
  sillyAlien: SillyAlienPortalArt,
  wordGarden: WordGardenPortalArt,
  connectDots: ConnectDotsPortalArt,
};
