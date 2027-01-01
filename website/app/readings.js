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
