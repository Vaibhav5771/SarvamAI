import { useSyncExternalStore } from "react";

import { opening } from "./opening";

const none = () => 0;

/** Smriti's sphere while the hall is on its way, and how much of it has come. A picture of her and not the live one:
    that would need the same graphics card, and the same three.js, that the hall is waiting for. */
export function HallOpening({ loading }: { loading: boolean }) {
  const come = useSyncExternalStore(opening.subscribe, opening.percent, none);
  const percent = loading ? come : 100;
  return (
    <div role="progressbar" aria-label="Opening the reading hall" aria-valuenow={percent} data-loading={loading} className="hall-opening">
      <div className="hall-opening-sphere">
        <div className="hall-opening-glow" />
        <div className="hall-opening-ball" />
        <div className="hall-opening-shine" />
      </div>
      <p className="hall-opening-count">
        {percent}
        <span>%</span>
      </p>
    </div>
  );
}
