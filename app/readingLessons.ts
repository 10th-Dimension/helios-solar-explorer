import type { EducationTarget } from './education';
import type { GalaxyId } from './galaxies';

export type ReadingSceneTarget = EducationTarget | { kind: 'galaxy'; id: GalaxyId };

export type ReadingLesson = {
  readonly id: string;
  readonly title: string;
  readonly introduction: string;
  readonly sections: readonly {
    readonly id: string;
    readonly title: string;
    readonly paragraphs: readonly string[];
    readonly sources: readonly { readonly label: string; readonly href: string }[];
    readonly scene?: { readonly label: string; readonly target: ReadingSceneTarget };
  }[];
  readonly questions: readonly {
    readonly id: string;
    readonly tier: 'Foundation' | 'Application' | 'Challenge';
    readonly sectionId: string;
    readonly prompt: string;
    readonly options: readonly {
      readonly id: string;
      readonly label: string;
      readonly feedback: string;
    }[];
    readonly correct: string;
  }[];
};
