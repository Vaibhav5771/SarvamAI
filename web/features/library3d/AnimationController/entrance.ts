/** What the page knows about the walk into the library. Kept free of three and
    GSAP, so the login form can ask for the walk without downloading either. */

export type Phase = "idle" | "walking" | "arrived" | "returning";
export type Outcome = "arrived" | "signed-out" | "unavailable";
/** Asked while walking up to the door, which opens only on `true`. */
export type StillSignedIn = () => Promise<boolean>;

export interface Stage {
  play(stillSignedIn: StillSignedIn, onPhase: (p: Phase) => void): Promise<Outcome>;
  skip(): void;
}

const STAGE_WAIT_MS = 3000;

let phase: Phase = "idle";
let stage: Stage | null = null;
let run: Promise<Outcome> | null = null;
let expected = false;
let onStage: (() => void) | null = null;
const listeners = new Set<() => void>();

function setPhase(next: Phase) {
  phase = next;
  listeners.forEach((l) => l());
}

/** The scene may still be loading, above all after the trip to Google and back. */
function stageReady(): Promise<Stage | null> {
  if (stage || !expected) return Promise.resolve(stage);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      onStage = null;
      resolve(stage);
    };
    const timer = setTimeout(done, STAGE_WAIT_MS);
    onStage = done;
  });
}

async function start(stillSignedIn: StillSignedIn): Promise<Outcome> {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return "unavailable";
  return (await stageReady())?.play(stillSignedIn, setPhase) ?? "unavailable";
}

export const entrance = {
  /** Call only once a session exists. A second call while walking joins the first. */
  play(stillSignedIn: StillSignedIn): Promise<Outcome> {
    run ??= start(stillSignedIn).finally(() => {
      run = null;
    });
    return run;
  },
  skip: () => stage?.skip(),
  /** Say whether a scene is on its way. Without one, signing in never waits. */
  expect(coming: boolean) {
    expected = coming;
    if (!coming) onStage?.();
  },
  attach(next: Stage) {
    stage = next;
    onStage?.();
    return () => {
      if (stage === next) stage = null;
      setPhase("idle");
    };
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  phase: () => phase,
};
