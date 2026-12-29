import { useEvidenceBoardButton } from '../../context/evidenceBoardContext';
import { useTranslations } from '../../context/LanguageContext';
import { DarkHeaderActionIconButton, PuzzleDarkHeaderActionIconButton } from '../styled';
import { texts } from './EvidenceBoard.i18n';
import { ButtonIcon, ButtonPlace, NewDot } from './styled';

export type BoardIcon = 'white' | 'transparent' | 'brown';

export default function BoardButton({ icon = 'transparent' }: { icon?: BoardIcon }) {
  const t = useTranslations(texts);
  const board = useEvidenceBoardButton();
  if (!board) return null;
  const Button = icon === 'white' ? PuzzleDarkHeaderActionIconButton : DarkHeaderActionIconButton;
  const label = board.hasNew ? t.openBoardNew : t.openBoard;
  return (
    <ButtonPlace>
      <Button type="button" onClick={board.open} aria-label={label} title={t.board}>
        <ButtonIcon src={`/images/evidence-board/board-icon-${icon}.svg`} alt="" />
      </Button>
      {board.hasNew && <NewDot src="/images/evidence-board/new-dot.svg" alt="" />}
    </ButtonPlace>
  );
}
