// Repeated notifications should not replace focused controls.
function sameReadings(a, b) {
  return a.battery === b.battery && a.model === b.model && a.firmware === b.firmware &&
    a.shiftMode === b.shiftMode && a.chainrings === b.chainrings && a.cassette === b.cassette &&
    a.leftCell === b.leftCell && a.rightCell === b.rightCell &&
    a.unverifiedFront?.number === b.unverifiedFront?.number && a.unverifiedFront?.count === b.unverifiedFront?.count &&
    a.rear?.number === b.rear?.number && a.rear?.count === b.rear?.count;
}

export function observeReadings(link, render) {
  let shown;
  let warning;

  function show(next) {
    clearTimeout(warning);
    warning = undefined;
    if (shown === next) return;
    shown = next;
    render(next);
  }

  const unsubscribe = link.observe(next => {
    if (shown?.status === "connected" && next.status === "connected" &&
        sameReadings(shown.snapshot, next.snapshot)) {
      if (shown.snapshot.problem === next.snapshot.problem) return show(shown);
      // The RD-R7150 sends unknown reports between valid gears. Delay only the warning.
      if (next.snapshot.rear && next.snapshot.problem === "invalidLength" && shown.snapshot.problem === "none") {
        warning ??= setTimeout(() => show(next), 500);
        return;
      }
    }
    show(next);
  });
  return () => {
    unsubscribe();
    clearTimeout(warning);
  };
}

// Count visits to a reported position, never elapsed time or the bike's lifetime counters.
export function sessionStats() {
  const visits = [Array(12).fill(0), Array(12).fill(0)];
  let previous, problem, lastBattery;
  const warnings = [];
  const levels = [];
  return snapshot => {
    const { rear, unverifiedFront: front, battery } = snapshot;
    if (snapshot.problem && snapshot.problem !== "none" && snapshot.problem !== problem) {
      warnings.unshift(snapshot.problem);
      warnings.length = Math.min(5, warnings.length);
    }
    problem = snapshot.problem;
    if (Number.isInteger(battery) && battery >= 0 && battery <= 100 && battery !== lastBattery) {
      levels.unshift(battery);
      levels.length = Math.min(5, levels.length);
      lastBattery = battery;
    }
    if ((!problem || problem === "none") && rear?.count === 12 && front?.count === 2 &&
        [1, 2].includes(front.number) && Number.isInteger(rear.number) && rear.number >= 1 && rear.number <= 12) {
      const current = [front.number, rear.number].join("/");
      if (current !== previous) visits[front.number - 1][rear.number - 1]++;
      previous = current;
    }
    return { visits, warnings, levels };
  };
}
