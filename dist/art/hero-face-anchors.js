/* Landmarks measured on the original movement artwork.
 * All lengths use a fraction of the frame's standing height (frame.unit).
 * x and y locate the midpoint between pupil centers relative to the existing
 * feet pivot, positive x to the right and positive y upward in the cel plane.
 * eyeSpan joins the two pupil centers. headWidth measures the solid outline
 * across the eye line, excluding loose hair strands.
 */
(function (game) {
  game.heroFaceAnchors = {
    preston: {
      idle:    { x: 0.07634, y: 0.82803, eyeSpan: 0.05893, headWidth: 0.20043 },
      strideA: { x: 0.12102, y: 0.81669, eyeSpan: 0.05150, headWidth: 0.19828 },
      passA:   { x: 0.09906, y: 0.82453, eyeSpan: 0.05304, headWidth: 0.19181 },
      strideB: { x: 0.11446, y: 0.80813, eyeSpan: 0.05396, headWidth: 0.19612 },
      passB:   { x: 0.11293, y: 0.82316, eyeSpan: 0.05228, headWidth: 0.19181 }
    },
    yuki: {
      idle:    { x: 0.04496, y: 0.79914, eyeSpan: 0.07459, headWidth: 0.24153 },
      strideA: { x: 0.06580, y: 0.79052, eyeSpan: 0.07250, headWidth: 0.24788 },
      passA:   { x: 0.06270, y: 0.82212, eyeSpan: 0.07318, headWidth: 0.24153 },
      strideB: { x: 0.05530, y: 0.79320, eyeSpan: 0.07128, headWidth: 0.24788 },
      passB:   { x: 0.08541, y: 0.82448, eyeSpan: 0.06681, headWidth: 0.25000 }
    }
  };
})(window.YR = window.YR || {});
