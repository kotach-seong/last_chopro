/**
 * [Template Method] 시간표 PDF 한 쪽에서 수업 목록을 읽는 순서는 같고,
 * 칸 위치(어느 x, 어느 줄)만 PDF 종류마다 다릅니다.
 *
 * - parsePage()가 정해진 순서(기준 줄 찾기 → 칸별로 읽기 → 수업 하나로 묶기)를 수행
 * - 하위 클래스는 칸 위치만 정해 줌 (전공 PDF: 수업 하나가 3줄 / 교양 PDF: 시간·강의실이 한 줄)
 */
import { textIn, type TextLine, type TextPage } from './pdfText.ts';

export interface RawCourse {
  source: string;
  page: number;
  /** 쪽 제목 (전공: 학과명, 교양: 교양 영역) */
  group: string;
  section: string;
  name: string;
  professor: string;
  roomText: string;
  scheduleText: string;
}

/** 칸 하나의 위치: x 범위와, 기준 줄에서 위아래로 얼마나 떨어진 줄인지(dy 범위) */
export interface Cell {
  x: [number, number];
  dy: [number, number];
}

/** 본문이 아닌 머리말·꼬리말을 거르기 위한 y 범위 */
const BODY_TOP = 470;
const BODY_BOTTOM = 40;
const TITLE_Y: [number, number] = [505, 525];

export abstract class TimetableLayout {
  abstract readonly source: string;
  /** 기준 줄 판별에 쓰는 분반·학점 칸의 x 범위 */
  protected abstract readonly sectionX: [number, number];
  protected abstract readonly creditX: [number, number];
  protected abstract readonly cells: Record<'name' | 'professor' | 'room' | 'schedule', Cell>;

  /** 템플릿 메서드: 한 쪽에서 수업 목록을 읽음 */
  parsePage(page: TextPage): RawCourse[] {
    const group = this.readTitle(page.lines);
    const body = page.lines.filter((l) => l.y < BODY_TOP && l.y > BODY_BOTTOM);
    return this.findAnchors(body).map((anchor) => ({
      source: this.source,
      page: page.page,
      group,
      section: textIn(anchor, ...this.sectionX),
      name: this.read(body, anchor, this.cells.name, ''),
      ...this.readProfessorAndRoom(body, anchor),
      scheduleText: this.read(body, anchor, this.cells.schedule, ''),
    }));
  }

  /** 담당교수·강의실 칸 읽기. 칸 경계가 애매한 PDF는 하위 클래스가 바꿔 씀(hook) */
  protected readProfessorAndRoom(lines: readonly TextLine[], anchor: TextLine): Pick<RawCourse, 'professor' | 'roomText'> {
    return {
      // 긴 이름은 다음 줄로 넘어가므로 줄 사이를 그냥 이어 붙임 (예: '로버트 허드' + '슨')
      professor: this.read(lines, anchor, this.cells.professor, ''),
      roomText: this.read(lines, anchor, this.cells.room, ' '),
    };
  }

  parse(pages: readonly TextPage[]): RawCourse[] {
    return pages.flatMap((page) => this.parsePage(page));
  }

  /** 기준 줄: 분반 칸에 숫자, 학점 칸에 "3.0" 같은 값이 있는 줄 */
  protected findAnchors(lines: readonly TextLine[]): TextLine[] {
    return lines.filter((line) => /^\d+$/.test(textIn(line, ...this.sectionX)) && /^\d+(\.\d)?$/.test(textIn(line, ...this.creditX)));
  }

  protected readTitle(lines: readonly TextLine[]): string {
    const title = lines.find((l) => l.y >= TITLE_Y[0] && l.y <= TITLE_Y[1]);
    return title ? title.words.map((w) => w.text).join(' ').replace(/\s*:\s*/, ':') : '';
  }

  /** 기준 줄 근처의 한 칸을 위에서 아래로 읽어 이어 붙임 */
  protected read(lines: readonly TextLine[], anchor: TextLine, cell: Cell, joiner: string): string {
    return this.linesIn(lines, anchor, cell.dy)
      .map((line) => textIn(line, ...cell.x))
      .filter(Boolean)
      .join(joiner)
      .trim();
  }

  /** 기준 줄에서 dy 범위 안에 있는 줄들 (위에서 아래 순서) */
  protected linesIn(lines: readonly TextLine[], anchor: TextLine, [from, to]: [number, number]): TextLine[] {
    return lines
      .filter((line) => {
        const dy = line.y - anchor.y;
        return dy >= from && dy <= to;
      })
      .sort((a, b) => b.y - a.y);
  }
}

/** 캠퍼스 이름으로 강의실 칸이 시작하는 위치 (예: '전주:', 글자 사이가 떨어진 '전 주:'도 포함) */
const CAMPUS_START = /(전\s*주|익\s*산|고\s*창|남\s*원|새\s*만\s*금)\s*:/;

/**
 * 전공 PDF: 수업 하나가 3줄
 *   1줄(기준): 분반 · 학점 · 강의실
 *   2줄(-10):  학년 · 구분 · 교과목명 · 담당교수 · 인원 · 언어
 *   3줄(-20):  인증 · 시간 · 요일/시간 (길면 -15.5, -25.5 두 줄로 나뉨)
 */
export class MajorLayout extends TimetableLayout {
  readonly source = '전공';
  protected readonly sectionX: [number, number] = [330, 370];
  protected readonly creditX: [number, number] = [375, 420];
  protected readonly cells = {
    name: { x: [125, 410], dy: [-17, -3] },
    professor: { x: [410, 500], dy: [-17, -3] },
    // 건물 이름이 길면 칸 왼쪽(575보다 앞)부터 시작함
    room: { x: [500, 900], dy: [-8, 8] },
    schedule: { x: [560, 900], dy: [-29, -11] },
  } satisfies Record<string, Cell>;
}

/**
 * 교양 PDF: 기준 줄 하나에 분반 · 학점 · 시간 · 담당교수 · 강의실 · 요일/시간
 *   교과목명은 아래 줄(-10), 요일/시간이 길면 위아래(+4.5, -5.5)로 나뉨
 */
export class LiberalLayout extends TimetableLayout {
  readonly source = '교양';
  protected readonly sectionX: [number, number] = [280, 300];
  protected readonly creditX: [number, number] = [330, 350];
  protected readonly cells = {
    name: { x: [0, 270], dy: [-18, -3] },
    // 이름·건물명이 길면 칸 가운데 정렬 때문에 왼쪽으로 밀려남 (예: 'JBNU인터내셔널센터'는 x=465)
    professor: { x: [395, 460], dy: [-8, 8] },
    room: { x: [460, 605], dy: [-8, 8] },
    schedule: { x: [605, 900], dy: [-8, 8] },
  } satisfies Record<string, Cell>;

  /**
   * 교양 PDF는 담당교수와 강의실 칸이 붙어 있고 둘 다 가운데 정렬이라,
   * 건물 이름이 길면 '전'이 교수 칸으로 넘어가기도 함 → 캠퍼스 이름이 나오는 곳에서 나눔
   */
  protected readProfessorAndRoom(lines: readonly TextLine[], anchor: TextLine): Pick<RawCourse, 'professor' | 'roomText'> {
    const [left] = this.cells.professor.x;
    const [, right] = this.cells.room.x;
    const boundary = this.cells.room.x[0];
    const professor: string[] = [];
    const room: string[] = [];
    for (const line of this.linesIn(lines, anchor, this.cells.room.dy)) {
      const text = textIn(line, left, right);
      const match = CAMPUS_START.exec(text);
      if (match) {
        professor.push(text.slice(0, match.index).trim());
        room.push(text.slice(match.index).trim());
      } else {
        professor.push(textIn(line, left, boundary));
        room.push(textIn(line, boundary, right));
      }
    }
    return { professor: professor.filter(Boolean).join(''), roomText: room.filter(Boolean).join(' ') };
  }
}
