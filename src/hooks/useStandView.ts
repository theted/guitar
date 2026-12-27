import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useFormStore } from "@/store";

/** Too short for the page as laid out: a phone on its side */
const SHORT_SCREEN = "(max-height: 520px)";

/**
 * Stand view: the neck fills the screen and everything else is one thin row,
 * to read from a music stand. Chosen with its button or F, and always on for a
 * phone on its side, where there is no room for anything else.
 */
export const useStandView = (): { stand: boolean; short: boolean } => {
  const chosen = useFormStore((state) => state.standView);
  const short = useMediaQuery(SHORT_SCREEN);
  return { stand: chosen || short, short };
};
