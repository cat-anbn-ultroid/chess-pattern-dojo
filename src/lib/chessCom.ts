import type { Puzzle } from '../types';

export function getChessComAnalysisUrl(puzzle: Puzzle): {
  url: string;
  isFullGame: boolean;
} {
  if (puzzle.chess_com_id) {
    const moveParam = Math.max(0, puzzle.ply - 1);
    return {
      url: `https://www.chess.com/analysis/game/live/${puzzle.chess_com_id}/analysis?move=${moveParam}`,
      isFullGame: true,
    };
  }

  if (puzzle.chess_com_url) {
    const match = puzzle.chess_com_url.match(/\/game\/(live|daily)\/(\d+)/i);
    if (match) {
      const moveParam = Math.max(0, puzzle.ply - 1);
      return {
        url: `https://www.chess.com/analysis/game/${match[1].toLowerCase()}/${match[2]}/analysis?move=${moveParam}`,
        isFullGame: true,
      };
    }
    return { url: puzzle.chess_com_url, isFullGame: true };
  }

  // Fallback until chess_com_id is attached: opens this exact position on Chess.com Analysis
  const params = new URLSearchParams({ fen: puzzle.fen });
  if (puzzle.my_color === 'black') {
    params.set('flip', 'true');
  }
  return {
    url: `https://www.chess.com/analysis?${params.toString()}`,
    isFullGame: false,
  };
}