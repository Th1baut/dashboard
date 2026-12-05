const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** Affiche un texte dont chaque chiffre défile comme un compteur mécanique. */
export function Rolling({ value }: { value: string }) {
  return (
    <span className="rolling" aria-label={value}>
      {value.split('').map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={i} className="rolling-digit" aria-hidden="true">
            <span className="rolling-strip" style={{ transform: `translateY(-${Number(ch)}em)` }}>
              {DIGITS.map((d) => <span key={d}>{d}</span>)}
            </span>
          </span>
        ) : (
          <span key={i} aria-hidden="true">{ch}</span>
        )
      )}
    </span>
  );
}
