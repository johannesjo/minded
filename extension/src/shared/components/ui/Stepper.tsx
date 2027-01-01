import { For, JSX } from "solid-js";
// @ts-ignore
import styles from "./Stepper.module.scss";

/** Where you are, as a row of small dots. The ones behind you lead back. */
export const Stepper = (props: {
  nrOfSteps: number;
  activeStep: number;
  onSetStep?: (step: number) => void;
  isNoGoBack?: boolean;
}): JSX.Element => {
  // Derived reactively: the onboarding flow shortens itself when the permission
  // steps don't apply (widget-only path), so the dot count can change mid-flow.
  const arr = () => Array.from({ length: props.nrOfSteps }, (_, i) => i);
  const isDone = (step: number) => step < props.activeStep;

  return (
    <div class={styles.stepper}>
      <For each={arr()}>
        {(step) => (
          <button
            type="button"
            class={styles.step}
            classList={{
              [styles.active]: step === props.activeStep,
              [styles.done]: isDone(step),
            }}
            aria-label={
              isDone(step)
                ? `Back to step ${step + 1}`
                : `Step ${step + 1} of ${props.nrOfSteps}`
            }
            aria-current={step === props.activeStep ? "step" : undefined}
            disabled={props.isNoGoBack || !isDone(step)}
            onClick={() => props.onSetStep?.(step)}
          />
        )}
      </For>
    </div>
  );
};

export default Stepper;
