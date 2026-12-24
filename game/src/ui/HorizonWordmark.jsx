// Slanted, cut-corner lettering. Each glyph uses a 60 unit cap height.
const glyphs = {
  H: [50, "M0 0H15V22H35V0H50V60H35V36H15V60H0Z"],
  U: [50, "M0 0H15V43L19 47H31L35 43V0H50V49L39 60H11L0 49Z"],
  M: [64, "M0 60V0H18L32 28L46 0H64V60H49V26L36 51H28L15 26V60Z"],
  A: [56, "M0 60L18 0H39L56 60H40L37 48H18L15 60ZM21 36H34L28 12Z"],
  N: [53, "M0 60V0H16L38 34V0H53V60H37L15 26V60Z"],
  O: [51, "M0 11L11 0H40L51 11V49L40 60H11L0 49ZM15 17V43L19 47H32L36 43V17L32 13H19Z"],
  V: [54, "M0 0H16L27 44L38 0H54L37 60H17Z"],
  E: [44, "M0 0H44V13H15V23H41V36H15V47H44V60H0Z"],
  R: [51, "M0 60V0H40L50 10V30L41 39L52 60H35L25 40H15V60ZM15 13V27H32L35 24V16L32 13Z"],
  I: [15, "M0 0H15V60H0Z"],
  D: [51, "M0 0H39L51 12V48L39 60H0ZM15 13V47H31L36 42V18L31 13Z"],
  L: [43, "M0 0H15V47H43V60H0Z"],
};
function Lettering({ word, tracking = 5, transform }) {
  let offset = 0;
  return <g transform={transform}>{[...word].map((symbol, index) => {
    const [width, path] = glyphs[symbol];
    const start = offset;
    offset += width + tracking;
    return <path key={index} fillRule="evenodd" d={path} transform={`translate(${start} 0)`} />;
  })}</g>;
}

export function HorizonWordmark() {
  return <svg className="horizon-wordmark" viewBox="0 0 425 171" fill="currentColor" aria-hidden="true" focusable="false">
    <g transform="translate(23 2) skewX(-9)">
      <Lettering word="HUMAN" />
      <g fill="#ffc260">
        <path d="M308 60L336 0H361L333 60ZM341 60L369 0H382L354 60ZM362 60L390 0H397L369 60Z" />
      </g>
      <Lettering word="OVERRIDE" transform="translate(0 66)" />
    </g>
    <g fill="#ffc260">
      <path d="M4 150H54L52 154H2ZM361 150H409L407 154H359Z"/>
      <Lettering word="OVERLOAD" tracking={42} transform="translate(66 140) skewX(-9) scale(.407)" />
    </g>
  </svg>;
}
