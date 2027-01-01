import { NOTICE_CUES } from "@src/shared/components/interaction/notice/notice.const";
import type { Answer } from "@src/dataInterface/syncData";
import { QuestionCategoryId } from "@src/shared/data/questions";
import {
  canMomentGreet,
  createKeptMoment,
  getMomentToShow,
  hasKeptMomentToday,
  isKeepable,
} from "@src/shared/data/keptMoments";

const MAY = (day: number, hour = 12) => new Date(2027, 4, day, hour);
const moment = (id: string, when: Date): Answer => ({
  ...createKeptMoment(`line ${id}`, when),
  id,
});
const old = ["a", "b", "c", "d", "e"].map((id, i) => moment(id, MAY(1 + i)));
const shownOn = (answers: Answer[], day: number, hour?: number) =>
  getMomentToShow(answers, new Date(2027, 5, day, hour ?? 12)).map((a) => a.id);

describe("keptMoments", () => {
  it("keeps a line as an ordinary answer without a question", () => {
    const now = MAY(3);
    expect(createKeptMoment("  the light\n on the   wall ", now)).toEqual({
      id: expect.any(String),
      qid: null,
      questionCategoryId: QuestionCategoryId.KeptMoments,
      val: "the light on the wall",
      ts: now.getTime(),
    });
    expect(isKeepable("  \n ")).toBe(false);
    expect(isKeepable("rain")).toBe(true);
  });

  it("only ever brings back one, and nothing if none was kept", () => {
    expect(getMomentToShow([], MAY(20))).toEqual([]);
    const other = {
      ...old[0],
      questionCategoryId: QuestionCategoryId.Gratitude,
    };
    expect(getMomentToShow([other], MAY(20))).toEqual([]);
    for (let day = 1; day <= 30; day++) {
      expect(shownOn(old, day)).toHaveLength(1);
    }
  });

  it("holds still all day, changes between days, and reaches every moment", () => {
    for (let day = 1; day <= 30; day++) {
      expect(shownOn(old, day, 0)).toEqual(shownOn(old, day, 23));
      expect(shownOn([...old].reverse(), day)).toEqual(shownOn(old, day));
    }
    const seen = Array.from({ length: 300 }, (_, i) => shownOn(old, i + 1)[0]);
    for (const { id } of old) {
      const share = seen.filter((s) => s === id).length / seen.length;
      expect(share).toBeGreaterThan(0.12);
      expect(share).toBeLessThan(0.28);
    }
  });

  it("does not reshuffle today's when another one goes", () => {
    for (let day = 1; day <= 30; day++) {
      const [id] = shownOn(old, day);
      const without = old.filter((a, i) => a.id === id || i % 2 === 0);
      expect(shownOn(without, day)).toEqual([id]);
    }
  });

  it("shows what was kept today, newest first, but never greets with it", () => {
    const early = moment("early", new Date(2027, 5, 9, 8));
    const late = moment("late", new Date(2027, 5, 9, 9));
    expect(shownOn([late, ...old, early], 9)).toEqual(["late"]);
    expect(canMomentGreet(late, new Date(2027, 5, 9, 23))).toBe(false);
    expect(canMomentGreet(late, new Date(2027, 5, 10, 0))).toBe(true);
    expect(hasKeptMomentToday([...old, late], new Date(2027, 5, 9, 23))).toBe(
      true,
    );
    expect(hasKeptMomentToday([...old, late], new Date(2027, 5, 10))).toBe(
      false,
    );
  });

  it("is offered only where a cue points outward, never at a feeling", () => {
    const outward = NOTICE_CUES.filter((c) => c.isOutward).map((c) => c.cue);
    expect(outward.length).toBeGreaterThan(3);
    for (const cue of outward) {
      expect(cue).not.toMatch(/feel|thought|body|jaw|shoulders|hands|judg/i);
    }
  });

  it("leaves the stored answers in their order", () => {
    const answers = [...old];
    getMomentToShow(answers, MAY(20));
    expect(answers).toEqual(old);
  });
});
