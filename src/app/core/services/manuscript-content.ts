export type ManuscriptBlockType = 'paragraph' | 'heading' | 'list-item';
export type ManuscriptHeadingLevel = 2 | 3 | 4 | 5;

export interface ManuscriptTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export interface ManuscriptContentBlock {
  type: ManuscriptBlockType;
  runs: ManuscriptTextRun[];
  level?: ManuscriptHeadingLevel;
  ordered?: boolean;
}

export function manuscriptBlockText(block: ManuscriptContentBlock): string {
  return block.runs.map((run) => run.text).join('');
}
